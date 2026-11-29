import type { Ctx } from "@keel/ctx";
import { owner, task } from "@keel/reactive";
import { attempt } from "@keel/schema";
import { Cancelled } from "./Cancelled.schema.ts";

/**
 * `run` once, `ms()` on `ctx.clock` after the last `push`; `cancel` drops a pending run. Each wait and its run are a
 * task of the scope `debounced` was called in (k.task): leaving it aborts the wait, and a rejection of `run` reaches
 * that scope's Boundary.
 */
export function debounced(
  ctx: Ctx,
  ms: () => number,
  run: () => void | Promise<void>,
): { push(): void; cancel(): void } {
  const at = owner();
  let pending: AbortController | undefined;
  const cancel = (): void => {
    pending?.abort();
    pending = undefined;
  };
  const push = (): void => {
    cancel();
    const mine = new AbortController();
    pending = mine;
    // The wait starts at the push, answered as a `Result`; the task that owns its run starts a microtask later.
    const waiting = attempt(
      () => ctx.clock.after(ms(), mine.signal),
      (x) => (x === mine.signal.reason ? Cancelled.make({}) : undefined),
    );
    at?.run(() =>
      task(ctx, async (signal) => {
        signal.addEventListener("abort", () => mine.abort());
        const waited = await waiting;
        if (!waited.ok && waited.error.code === "tables.cancelled") return;
        if (pending === mine) pending = undefined;
        await run();
      }),
    );
  };
  return { push, cancel };
}
