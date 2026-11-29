import { everyEvent } from "../unsafe/everyEvent.ts";
import type { Ctx } from "./Ctx.ts";
import type { CtxEvent } from "./CtxEvent.ts";
import type { ObservedEvent } from "./ObservedEvent.ts";
import type { EveryKind } from "./internal/EveryKind.ts";
import type { Observer } from "./internal/Observer.ts";
import { hubOf } from "./internal/hubOf.ts";
import { narrowEvent } from "./internal/narrowEvent.ts";

/**
 * Subscribe `fn` to the events of `kinds` kernel code reports on `ctx` (k.ctx Observers), synchronously and in order;
 * `'*'` is every kind. `fn` first receives the ctx's current `nav`, then the `error` events reported since it (the
 * first 16), each when `kinds` takes it, so an observer started late still sees a first-load error. Only an observer
 * naming `'error'` takes errors from the platform's report (k.ctx Reports); `'*'` receives them and takes none. A
 * throw in `fn` is dropped. Returns the stop function; after it runs `fn` gets nothing more. Idempotent. Observing is
 * a capability: a module calling it lists `observe` in its manifest `capabilities`, which `keel check` enforces (E1156).
 */
export function observe<K extends CtxEvent["kind"] = never>(
  ctx: Ctx,
  kinds: EveryKind<K> | readonly [K, ...K[]],
  fn: (event: NoInfer<ObservedEvent<K>>) => void,
): () => void {
  const own = hubOf(ctx);
  // The function filters by kind itself, so a hub calls every observer's and only `takesErrors` reads `kinds`.
  const me: Observer =
    kinds === "*"
      ? { kinds, fn: (event) => fn(everyEvent<K>(event)) }
      : {
          kinds,
          fn: (event) => {
            const of = narrowEvent(kinds, event);
            if (of !== undefined) fn(of);
          },
        };
  own.fns.push(me);
  for (const kept of [...(own.nav === undefined ? [] : [own.nav]), ...own.errors])
    try {
      me.fn(kept);
    } catch {
      // Same isolation as report.
    }
  return () => {
    const i = own.fns.indexOf(me);
    if (i >= 0) own.fns.splice(i, 1);
  };
}
