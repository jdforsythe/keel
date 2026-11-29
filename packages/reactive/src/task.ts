import type { Ctx } from "@keel/ctx";
import { driven, report } from "@keel/ctx/internal";
import { isResult } from "@keel/schema/internal";
import type { Node } from "./internal/Node.ts";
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

/** E1203's message for `task` (k.task Owners): the browser carries no owner across an `await`. */
const OUTSIDE =
  "task outside a scope: capture const o = owner() before the first await and call o.run(() => task(ctx, work))";

/** A coded refusal; E1209's text is what the process's mark set (`serverProcess.message`): in a page, the bare code. */
const refused = (code: "E1203" | "E1209", message: string): Error & { code: string; see: string } =>
  Object.assign(new Error(message === "" ? code : message), {
    code,
    see: "k.task",
  });

/**
 * The cancellation (k.task Failures): `reason` itself, or an object named `AbortError` (a library's word for having
 * stopped as told), or an error whose `cause` chain, 8 deep, reaches either.
 */
const cancelled = (error: unknown, reason: unknown): boolean => {
  let e = error;
  for (let i = 0; i <= 8; i++) {
    if (e === reason) return true;
    if (typeof e !== "object" || e === null) return false;
    if (Reflect.get(e, "name") === "AbortError") return true;
    e = Reflect.get(e, "cause");
  }
  return false;
};

/** A failed `Result`'s error code, the message its report carries (k.failures Owners' results). */
const failedCode = (v: unknown): string | undefined => (isResult(v) && !v.ok ? v.error.code : undefined);

/** A rejection's text: a failed `Result`'s code as it is, any other reason by `String`. */
const textOf = (reason: unknown): string => (reason instanceof FailedResult ? reason.message : String(reason));

/** The reason a task's failed `Result` is reported with: an `Error` whose message is the error's code. */
class FailedResult extends Error {}

/** One ctx `error` event in the router's form (k.ctx Reports): `keel.unexpected`, the reason as text. */
const toCtx = (ctx: Ctx, reason: unknown): void =>
  report(ctx, { kind: "error", error: { code: "keel.unexpected", message: textOf(reason), data: { at: "" } } });

/**
 * Browser work the running scope owns (k.task): `work` starts in a microtask, untracked, with that scope as
 * `owner()` until its first `await`; disposing the scope aborts `signal` before its `onDispose` hooks run. A throw or
 * rejection goes to the nearest `onError` from the scope up (a Boundary's among them); with none, once the scope is
 * disposed, or when that `onError` throws, it is one ctx `error` event; a rejection after the abort with `signal.reason`,
 * an `AbortError`, or an error whose `cause` chain reaches either, is the cancellation and is not reported; a resolved
 * failed `Result` is reported as a rejection, its code as the message. Nothing reaches the process. While a server renders a document a
 * task does not run; anywhere else on a server it throws E1209 before `work`. E1203 outside a scope. Under
 * `simulate` its work is work in flight, named `task`.
 */
export function task(ctx: Ctx, work: (signal: AbortSignal) => Promise<unknown>): void {
  if (serverRender.on) {
    serverRender.work = true;
    return;
  }
  if (serverProcess.on || serverProcess.here()) throw refused("E1209", serverProcess.message);
  const home = scopeNode();
  if (home === null) throw refused("E1203", OUTSIDE);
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
    if (ac.signal.aborted && cancelled(error, ac.signal.reason)) return;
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
    running.then((value) => {
      // Work that resolves to a failed `Result` is reported as a rejection is, its code as the message.
      const code = failedCode(value);
      if (code === undefined) done();
      else failed(new FailedResult(code));
    }, failed);
  });
}
