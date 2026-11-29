// A sim clock's frame timers (k.motion Choice): they run inside `advance`, re-arm within it, and cancel. Seed 1337.
import * as fc from "fast-check";
import { describe, expect, test } from "vitest";
import { createCtx } from "../src/index.ts";
import { frameTimers } from "../src/internal/frameTimers.ts";

const SEED = 1337;

describe("frame timers", () => {
  test("a timer that re-arms runs once per period crossed in one advance (property)", () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 40 }), fc.integer({ min: 0, max: 400 }), (period, ms) => {
        const ctx = createCtx({ mode: "sim", seed: SEED });
        const schedule = frameTimers.get(ctx.clock);
        if (schedule === undefined) throw new Error("a sim clock has frame timers");
        const seen: number[] = [];
        const arm = (): void => {
          schedule(period, () => {
            seen.push(ctx.clock.now());
            arm();
          });
        };
        arm();
        ctx.clock.advance(ms);
        expect(seen).toEqual(Array.from({ length: Math.floor(ms / period) }, (_, i) => (i + 1) * period));
        expect(ctx.clock.now()).toBe(ms);
      }),
      { seed: SEED, numRuns: 60 },
    );
  });

  test("a cancelled timer does not run, and frame timers are no `next()` deadline", () => {
    const ctx = createCtx({ mode: "sim", seed: SEED });
    const schedule = frameTimers.get(ctx.clock);
    let runs = 0;
    const cancel = schedule?.(16, () => runs++);
    expect("next" in ctx.clock ? ctx.clock.next() : null).toBeNull();
    cancel?.();
    ctx.clock.advance(100);
    expect(runs).toBe(0);
  });

  test("a real clock has no frame timers", () => {
    expect(frameTimers.get(createCtx({ mode: "real", seed: SEED }).clock)).toBeUndefined();
  });
});
