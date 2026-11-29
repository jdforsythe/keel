import type { Ctx } from "@keel/ctx";
import { frameTimers } from "@keel/ctx/internal";
import { harnessed } from "./harnessed.ts";

/**
 * Whether no animation runs for a render on `ctx` (k.runtime Motion): the test harness's ctxs and every sim ctx, whose
 * clock has frame timers, so `fire` and `settle` resolve on the final DOM with no sleep and no clock moved.
 */
export function stillFor(ctx: Ctx | undefined): boolean {
  return ctx !== undefined && (harnessed().has(ctx) || frameTimers.get(ctx.clock) !== undefined);
}
