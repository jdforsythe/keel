// `appearance(ctx).set` with no document (k.motion Choice): under a sim ctx in a realm with no document, a motion pick
// alone is held by the ctx; a pick that also names a scheme or a theme, or names nothing, is refused.
import { createCtx } from "@keel/ctx";
import { computed, scope } from "@keel/reactive";
import { appearance } from "@keel/ui";
import { describe, expect, it } from "vitest";

const SEED = 1337;

describe("appearance with no document", () => {
  it("a motion pick alone is held, and a computed reading motion() runs again", () => {
    const s = scope(
      () => {
        const a = appearance(createCtx({ mode: "sim", seed: SEED }));
        let runs = 0;
        const read = computed(() => {
          runs++;
          return a.motion();
        });
        expect(read.get()).toBe("system");
        expect(a.set({ motion: "reduce" })).toBe(true);
        expect(read.get()).toBe("reduce");
        expect(runs).toBe(2);
        expect(a.reduced()).toBe(true);
      },
      { detached: true },
    );
    s.dispose();
  });

  it("a scheme or theme with the motion pick, or a pick of nothing, is refused with no change", () => {
    const s = scope(
      () => {
        const a = appearance(createCtx({ mode: "sim", seed: SEED }));
        expect(a.set({ scheme: "dark", motion: "reduce" })).toBe(false);
        expect(a.set({ theme: "default", motion: "reduce" })).toBe(false);
        expect(a.set({})).toBe(false);
        expect(a.motion()).toBe("system");
      },
      { detached: true },
    );
    s.dispose();
  });
});
