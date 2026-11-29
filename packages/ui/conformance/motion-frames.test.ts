// Spec: k.motion, clause "Under a sim ctx, `frames(ctx, step)` in a scope with `step` counting its calls: `ctx.clock.advance(160)` makes 10 calls each with `dt` 16; after `step` returns `false`, or after the scope is disposed, `advance(160)` makes none."
// Seed: 1337 (properties over the time advanced).
// Assumed: `frames` is imported from `@keel/ui` as the spec says; a test's root scope is detached and disposed.
import { createCtx } from "@keel/ctx";
import { scope } from "@keel/reactive";
import { frames } from "@keel/ui";
import fc from "fast-check";
import { describe, expect, test } from "vitest";

const SEED = 1337;
const sim = () => createCtx({ mode: "sim", seed: SEED });

describe("k.ctx Motion: frames(ctx, step) under a sim ctx", () => {
  test("`advance(160)` makes 10 calls, each with `dt` 16", () => {
    const ctx = sim();
    const dts: number[] = [];
    const s = scope(
      () => {
        frames(ctx, (dt: number) => {
          dts.push(dt);
        });
      },
      { detached: true },
    );
    ctx.clock.advance(160);
    s.dispose();
    expect(dts).toEqual(Array.from({ length: 10 }, () => 16));
  });

  test("after `step` returns `false`, `advance(160)` makes no further call", () => {
    const ctx = sim();
    let calls = 0;
    const s = scope(
      () => {
        frames(ctx, () => {
          calls++;
          return calls < 3;
        });
      },
      { detached: true },
    );
    ctx.clock.advance(160);
    expect(calls).toBe(3);
    ctx.clock.advance(160);
    s.dispose();
    expect(calls).toBe(3);
  });

  test("after the scope is disposed, `advance(160)` makes none", () => {
    const ctx = sim();
    let calls = 0;
    const s = scope(
      () => {
        frames(ctx, () => {
          calls++;
        });
      },
      { detached: true },
    );
    ctx.clock.advance(32);
    s.dispose();
    const seen = calls;
    ctx.clock.advance(160);
    expect(calls).toBe(seen);
  });

  test("`n` times 16 ms of the clock make `n` calls (property)", () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 60 }), (n) => {
        const ctx = sim();
        let calls = 0;
        const s = scope(
          () => {
            frames(ctx, () => {
              calls++;
            });
          },
          { detached: true },
        );
        ctx.clock.advance(n * 16);
        s.dispose();
        expect(calls).toBe(n);
      }),
      { seed: SEED, numRuns: 50 },
    );
  });
});
