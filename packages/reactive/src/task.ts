import type { Ctx } from "@keel/ctx";
import { driven, report } from "@keel/ctx/internal";
import type { Node } from "./internal/Node.ts";
import { fail } from "./internal/fail.ts";
import { rt } from "./internal/rt.ts";
import { serverProcess } from "./internal/serverProcess.ts";
import { serverRender } from "./internal/serverRender.ts";

/** The scope node the running code belongs to: the nearest owner with a public handle. */
const scopeNode = (): Node | null => {
  for (let n = rt.owner; n; n = n.owner) if (n.handle) return n;
  return null;
};

/** The `onError` of the nearest scope from `n` up, `n`'s own included. */
const handlerFrom = (n: Node): ((error: unknown) => void) | undefined => {
  for (let o: Node | null = n; o; o = o.owner) if (o.onError) return o.onError;
  return undefined;
};

/** One ctx `error` event in the router's form (k.ctx Reports): `keel.unexpected`, the reason as text. */
const toCtx = (ctx: Ctx, reason: unknown): void =>
  report(ctx, { kind: "error", error: { code: "keel.unexpected", message: String(reason), data: { at: "" } } });

/**
 * Browser work the running scope owns (k.reactive Tasks): `work` starts in a microtask, untracked, with that scope as
 * `owner()` until its first `await`; disposing the scope aborts `signal` before its `onDispose` hooks run. A throw or
 * rejection goes to the nearest `onError` from the scope up (a Boundary's among them); with none, once the scope is
 * disposed, or when that `onError` throws, it is one ctx `error` event; a rejection with `signal.reason` after the
 * abort is the cancellation and is not reported. Nothing reaches the process. While a server renders a document a
 * task does not run; anywhere else on a server it throws E1209 before `work`. E1203 outside a scope. Under
 * `simulate` its work is work in flight, named `task`.
 */
export function task(ctx: Ctx, work: (signal: AbortSignal) => Promise<unknown>): void {
  if (serverRender.on) return;
  if (serverProcess.on || serverProcess.here())
    throw fail("E1209", "task on a server: await the work, enqueue a job or use a runner");
  const home = scopeNode();
  if (home === null) throw fail("E1203", "task() outside any scope; call it in a component or scope(fn)");
  if (home.gone) return;
  const ac = new AbortController();
  const abort = (): void => ac.abort();
  // First among the scope's hooks, so the abort comes before every `onDispose` hook already registered.
  home.hooks = [abort, ...(home.hooks ?? [])];
  const done = (): void => {
    if (home.hooks !== undefined) home.hooks = home.hooks.filter((h) => h !== abort);
  };
  const failed = (error: unknown): void => {
    done();
    if (ac.signal.aborted && error === ac.signal.reason) return;
    const to = home.gone ? undefined : handlerFrom(home);
    if (to === undefined) toCtx(ctx, error);
    else
      try {
        to(error);
      } catch (again) {
        toCtx(ctx, again);
      }
  };
  queueMicrotask(() => {
    if (home.gone || ac.signal.aborted) return;
    const prev = { owner: rt.owner, reaction: rt.reaction };
    rt.owner = home;
    rt.reaction = null;
    let running: Promise<unknown>;
    try {
      running = Promise.resolve(work(ac.signal));
    } catch (error) {
      running = Promise.reject(error);
    } finally {
      rt.owner = prev.owner;
      rt.reaction = prev.reaction;
    }
    driven.get(ctx.clock)?.task?.(running);
    running.then(done, failed);
  });
}
