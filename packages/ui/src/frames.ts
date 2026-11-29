import type { Ctx } from "@keel/ctx";
import { frameTimers } from "@keel/ctx/internal";
import { owner, task } from "@keel/reactive";
import { appearance } from "./appearance.ts";

/** A frame's length under a sim ctx: `advance(160)` is 10 frames (k.motion Choice). */
const FRAME_MS = 16;

/**
 * Runs `step(dt, reduced)` once per frame, `dt` the milliseconds since the last call and `reduced` what
 * `appearance(ctx).reduced()` is (k.motion Choice): on the platform's
 * animation frame in a browser, on each 16 ms of `ctx.clock` under a sim ctx. It is a task (k.task) of the running
 * scope: disposing the scope stops it, as does `step` returning `false`; a throw in `step` goes where the scope's
 * errors go; on a server it is E1209, outside a scope E1203. It runs whatever `reduced` says: a step honours it by
 * showing the end state at once.
 */
export function frames(ctx: Ctx, step: (dt: number, reduced: boolean) => unknown): void {
  const look = appearance(ctx);
  const settle: { end: () => void; fail: (e: unknown) => void } = { end: () => {}, fail: () => {} };
  const ended = new Promise<void>((resolve, reject) => {
    settle.end = resolve;
    settle.fail = reject;
  });
  let stop = (): void => {};
  let done = false;
  const finish = (): void => {
    if (done) return;
    done = true;
    stop();
    settle.end();
  };
  task(ctx, (signal) => {
    signal.addEventListener("abort", finish, { once: true });
    return ended;
  });
  const home = owner();
  if (home === undefined) return;
  home.onDispose(finish);
  const tick = (dt: number): void => {
    if (done) return;
    let more: unknown;
    try {
      more = step(dt, look.reduced());
    } catch (e) {
      done = true;
      stop();
      settle.fail(e);
      return;
    }
    if (more === false) finish();
    else if (!done) stop = schedule();
  };
  const timer = frameTimers.get(ctx.clock);
  const raf = globalThis.requestAnimationFrame;
  let last = ctx.clock.now();
  const schedule = (): (() => void) => {
    if (timer !== undefined) return timer(FRAME_MS, () => tick(FRAME_MS));
    if (typeof raf !== "function") return () => {};
    const id = raf.call(globalThis, () => {
      const now = ctx.clock.now();
      const dt = now - last;
      last = now;
      tick(dt);
    });
    return () => globalThis.cancelAnimationFrame(id);
  };
  stop = schedule();
}
