// @vitest-environment happy-dom
// Spec: k.motion, clause "`frames(ctx, step)` (`@keel/ui`) calls `step(dt, reduced)`, `dt` the ms since the last call and `reduced` what `reduced()` is, once per frame: the platform's animation frame in a browser, each 16 ms of `ctx.clock` under a sim ctx (`advance(160)` is 10 calls). ... It runs whatever `reduced` says; a step honours it by showing the end state."
// Seed: 1337 (property over the picks made between frames).
// Assumed: the document and cookie are happy-dom's, as motion-appearance.test.ts runs them; `reduced` is read at each call, so a pick between two frames shows in the next call.
import { createCtx } from "@keel/ctx";
import { scope } from "@keel/reactive";
import { appearance, frames } from "@keel/ui";
import fc from "fast-check";
import { afterEach, describe, expect, test } from "vitest";

const SEED = 1337;
afterEach(() => {
  document.documentElement.removeAttribute("data-k-motion");
  document.cookie = "keel-motion=; Path=/; Expires=Thu, 01 Jan 1970 00:00:00 GMT";
});

describe("k.motion Choice: frames(ctx, step) passes `reduced`", () => {
  test("`step` is called with `reduced` `false` under a sim ctx before `set`", () => {
    const ctx = createCtx({ mode: "sim", seed: SEED });
    const seen: boolean[] = [];
    const s = scope(
      () => {
        frames(ctx, (_dt: number, reduced: boolean) => {
          seen.push(reduced);
        });
      },
      { detached: true },
    );
    ctx.clock.advance(160);
    s.dispose();
    expect(seen).toEqual(Array.from({ length: 10 }, () => false));
  });

  test("after `set({ motion: 'reduce' })`, `step` is still called each frame and gets `reduced` `true`", () => {
    const ctx = createCtx({ mode: "sim", seed: SEED });
    const seen: boolean[] = [];
    const s = scope(
      () => {
        appearance(ctx).set({ motion: "reduce" });
        frames(ctx, (_dt: number, reduced: boolean) => {
          seen.push(reduced);
        });
      },
      { detached: true },
    );
    ctx.clock.advance(160);
    s.dispose();
    expect(seen).toEqual(Array.from({ length: 10 }, () => true));
  });

  test("`reduced` in each call is what `reduced()` is at that frame, whatever picks were made between frames (property)", () => {
    fc.assert(
      fc.property(fc.array(fc.boolean(), { minLength: 1, maxLength: 12 }), (flags) => {
        const picks = flags.map((f): "reduce" | "system" => (f ? "reduce" : "system"));
        const ctx = createCtx({ mode: "sim", seed: SEED });
        const seen: boolean[] = [];
        let a: ReturnType<typeof appearance> | undefined;
        const s = scope(
          () => {
            a = appearance(ctx);
            frames(ctx, (_dt: number, reduced: boolean) => {
              seen.push(reduced);
            });
          },
          { detached: true },
        );
        for (const p of picks) {
          a?.set({ motion: p });
          ctx.clock.advance(16);
        }
        s.dispose();
        expect(seen).toEqual(picks.map((p) => p === "reduce"));
      }),
      { seed: SEED, numRuns: 30 },
    );
  });
});
