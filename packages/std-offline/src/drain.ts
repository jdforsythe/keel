import { type Ctx, observe } from "@keel/ctx";
import { owner, task } from "@keel/reactive";
import { defect } from "@keel/schema";
import type { Outbox } from "./Outbox.type.ts";
import { configOf } from "./internal/configOf.ts";
import { flowOf } from "./internal/flowOf.ts";
import { flush } from "./internal/flush.ts";
import { load } from "./internal/load.ts";
import { own } from "./internal/own.ts";

/**
 * Inside a scope (E1203 outside one): load the outbox stored in `ctx.storage`, once per ctx (adding, in order, each
 * entry the store lacks, `sending` as `queued`, while the entries stay within `limit` and `maxBytes`), make `owner` the
 * ctx's owner (each entry of another owner, or stored with an `origin` or no `owner`, is `failed` with `offline.owner`
 * and never posted), flush that owner's entries, and flush again on each `{ kind: 'net', online: true }` until the scope
 * is disposed, which also drops the retry pending on this ctx. Each ctx reaches only the entries it added or loaded.
 * It returns nothing: the work is a task of the caller's scope (k.reactive Tasks).
 */
export function drain(ctx: Ctx, o: Outbox<object>, opts: { readonly owner: string }): void {
  const sc = owner();
  if (sc === undefined) {
    defect("drain() outside a scope", { code: "E1203" });
    return;
  }
  const c = configOf(o);
  // The caller's scope owns the drain: leaving it aborts the load and the first flush, and a failure reaches its Boundary.
  sc.onDispose(
    observe(ctx, ["net"], (e) => {
      if (e.online) sc.run(() => task(ctx, () => flush(ctx, c)));
    }),
  );
  // The scope's end also drops the retry pending on this ctx, and any the post in flight would arm.
  sc.onDispose(() => {
    const f = flowOf(c, ctx);
    f.ended = true;
    f.timer.abort();
  });
  task(ctx, async () => {
    await load(ctx, c);
    await own(ctx, c, opts.owner);
    await flush(ctx, c);
  });
}
