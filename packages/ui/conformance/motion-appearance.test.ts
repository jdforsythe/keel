// @vitest-environment happy-dom
// Spec: k.motion, clause "Under a sim ctx, `appearance(ctx).reduced()` is `false`; after `appearance(ctx).set({ motion: 'reduce' })`, which returns `true`, it is `true`, `<html>` has `data-k-motion=\"reduce\"` and `document.cookie` holds `keel-motion=reduce`; after `set({ motion: 'system' })` it is `false` and neither is present."
// Seed: 1337 (the property alternates the two values).
// Assumed: the sim ctx is `createCtx({ mode: 'sim', seed })` and the document is happy-dom's, as the neighbouring `appearance` cases (prove-e1716's scheme and theme cases) run it; `appearance(ctx)` is read inside a detached scope that is disposed.
import { createCtx } from "@keel/ctx";
import { scope } from "@keel/reactive";
import { appearance } from "@keel/ui";
import fc from "fast-check";
import { afterEach, describe, expect, test } from "vitest";

const SEED = 1337;
afterEach(() => {
  document.documentElement.removeAttribute("data-k-motion");
  // happy-dom keeps a `Max-Age=0` cookie with an empty value; a past `Expires` removes it.
  document.cookie = "keel-motion=; Path=/; Expires=Thu, 01 Jan 1970 00:00:00 GMT";
});

/** Runs `fn` in a detached scope, disposes it, and returns what `fn` returned (undefined when it threw before returning). */
const inScope = <T>(fn: () => T): T | undefined => {
  const box: T[] = [];
  scope(
    () => {
      box.push(fn());
    },
    { detached: true },
  ).dispose();
  return box[0];
};

describe("k.ctx Motion: appearance(ctx).reduced and set({ motion })", () => {
  test("`reduced()` is `false` under a sim ctx before `set`", () => {
    expect(inScope(() => appearance(createCtx({ mode: "sim", seed: SEED })).reduced())).toBe(false);
  });

  test("`set({ motion: 'reduce' })` returns `true`, then `reduced()` is `true`, `<html>` has `data-k-motion=\"reduce\"` and `document.cookie` holds `keel-motion=reduce`", () => {
    const r = inScope(() => {
      const a = appearance(createCtx({ mode: "sim", seed: SEED }));
      const ok = a.set({ motion: "reduce" });
      return { ok, reduced: a.reduced(), motion: a.motion() };
    });
    expect(r).toEqual({ ok: true, reduced: true, motion: "reduce" });
    expect(document.documentElement.getAttribute("data-k-motion")).toBe("reduce");
    expect(document.cookie).toContain("keel-motion=reduce");
  });

  test("`set({ motion: 'system' })` makes `reduced()` `false` and removes the attribute and the cookie", () => {
    const r = inScope(() => {
      const a = appearance(createCtx({ mode: "sim", seed: SEED }));
      a.set({ motion: "reduce" });
      a.set({ motion: "system" });
      return { reduced: a.reduced(), motion: a.motion() };
    });
    expect(r).toEqual({ reduced: false, motion: "system" });
    expect(document.documentElement.hasAttribute("data-k-motion")).toBe(false);
    expect(document.cookie).not.toContain("keel-motion");
  });

  test("after any sequence of picks, `reduced()` is true exactly when the last pick was `reduce` (property)", () => {
    fc.assert(
      fc.property(
        fc.array(fc.constantFrom<"reduce" | "system">("reduce", "system"), { minLength: 1, maxLength: 8 }),
        (picks) => {
          const last = picks[picks.length - 1];
          const reduced = inScope(() => {
            const a = appearance(createCtx({ mode: "sim", seed: SEED }));
            for (const p of picks) a.set({ motion: p });
            return a.reduced();
          });
          expect(reduced).toBe(last === "reduce");
          expect(document.documentElement.hasAttribute("data-k-motion")).toBe(last === "reduce");
        },
      ),
      { seed: SEED, numRuns: 40 },
    );
  });
});
