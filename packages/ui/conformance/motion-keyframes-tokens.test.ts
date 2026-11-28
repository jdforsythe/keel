// Spec: k.values, clause "With tokens `opacity: { 0: '0', 1: '1' }` and `shift: { down: '0 8px' }`, `keyframes: { fade: { from: { opacity: '0' } }, rise: { from: { opacity: '0', shift: 'down' }, to: { opacity: '1' }, reduced: 'fade' } }` is accepted, and `TokenSchema` refuses with rule `format` under `keyframes.rise` a `reduced` of `'rise'`, `'nope'` or keyframes holding `scale`, and a frame holding `p: '2'` or `shift: 'nope'` or keyed `'100%'`."
// Seed: 1337 (the property draws integer percent keys).
// A refusal's rule and path are read from `error.data.issues`; "under `keyframes.rise`" is read as a path that begins `keyframes.rise` (the spec fixes the prefix, not the remainder).
import fc from "fast-check";
import { describe, expect, test } from "vitest";
import { SEED, accepted, issuesOf } from "./motion-support.ts";

const base = { opacity: { 0: "0", 1: "1" }, shift: { down: "0 8px" } };
const FADE = { from: { opacity: "0" } };
const RISE = { from: { opacity: "0", shift: "down" }, to: { opacity: "1" }, reduced: "fade" };
const withRise = (rise: unknown, extra: Record<string, unknown> = {}) => ({
  ...base,
  ...extra,
  keyframes: { fade: FADE, rise },
});
const refusedUnderRise = (t: unknown): boolean =>
  (issuesOf(t) ?? []).some((i) => i.rule === "format" && i.path.join(".").startsWith("keyframes.rise"));

describe("k.values: keyframes tokens", () => {
  test("`fade` and `rise` with `reduced: 'fade'` are accepted", () => {
    expect(accepted(withRise(RISE))).toBe(true);
  });

  test("a `reduced` of `'rise'` (itself), `'nope'` (unknown) or keyframes holding `scale` is refused with rule `format` under `keyframes.rise`", () => {
    expect(refusedUnderRise(withRise({ ...RISE, reduced: "rise" }))).toBe(true);
    expect(refusedUnderRise(withRise({ ...RISE, reduced: "nope" }))).toBe(true);
    const t = {
      ...base,
      scale: { big: "2" },
      keyframes: { sc: { from: { scale: "big" } }, rise: { ...RISE, reduced: "sc" } },
    };
    expect(refusedUnderRise(t)).toBe(true);
  });

  test("a frame holding `p: '2'`, `shift: 'nope'` or keyed `'100%'` is refused with rule `format` under `keyframes.rise`", () => {
    expect(refusedUnderRise(withRise({ from: { p: "2" }, to: { opacity: "1" } }))).toBe(true);
    expect(refusedUnderRise(withRise({ from: { shift: "nope" }, to: { opacity: "1" } }))).toBe(true);
    expect(refusedUnderRise(withRise({ from: { opacity: "0" }, "100%": { opacity: "1" } }))).toBe(true);
  });

  test("a frame keyed by an integer percent is accepted from 1 to 99 and refused outside it (property)", () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 120 }), (n) => {
        const t = withRise({ from: { opacity: "0" }, [`${n}%`]: { opacity: "1" } }, {});
        const t2 = { ...t, keyframes: { rise: t.keyframes.rise } };
        expect(accepted(t2)).toBe(n >= 1 && n <= 99);
      }),
      { seed: SEED, numRuns: 150 },
    );
  });
});
