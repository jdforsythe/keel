// Spec: k.values, clause "`TokenSchema` accepts `ease: { a: 'cubic-bezier(0.2, 0, 0, 1)' }`, `ease: { a: 'linear(0, 0.6 40%, 1)' }`, `motion: { a: { full: '240ms', reduced: '120ms' } }`, `opacity: { a: '0.6' }`, `shift: { a: '0 -8px' }`, `scale: { a: '0 1' }` and `rotate: { a: '1turn' }`; and refuses with rule `format` at that path each of `ease: { a: 'cubic-bezier(2, 0, 0, 1)' }`, `ease: { a: 'cubic-bezier(0.2,0,0,1)' }`, `motion: { a: '-1ms' }`, `opacity: { a: '1.5' }`, `shift: { a: '8px' }` and `rotate: { a: '2turn' }`."
// Seed: 1337 (the property draws well-formed and out-of-range values of each form).
// A refusal's rule and path are read from `error.data.issues` as the neighbouring token-values case reads them.
import fc from "fast-check";
import { describe, expect, test } from "vitest";
import { SEED, accepted, refusedAt } from "./motion-support.ts";

describe("k.values: the motion, ease, opacity, shift, scale and rotate forms", () => {
  test("`TokenSchema` accepts the seven well-formed values", () => {
    expect(accepted({ ease: { a: "cubic-bezier(0.2, 0, 0, 1)" } })).toBe(true);
    expect(accepted({ ease: { a: "linear(0, 0.6 40%, 1)" } })).toBe(true);
    expect(accepted({ motion: { a: { full: "240ms", reduced: "120ms" } } })).toBe(true);
    expect(accepted({ opacity: { a: "0.6" } })).toBe(true);
    expect(accepted({ shift: { a: "0 -8px" } })).toBe(true);
    expect(accepted({ scale: { a: "0 1" } })).toBe(true);
    expect(accepted({ rotate: { a: "1turn" } })).toBe(true);
  });

  test("`TokenSchema` refuses with rule `format` at that path each of the six malformed values", () => {
    expect(refusedAt({ ease: { a: "cubic-bezier(2, 0, 0, 1)" } }, "ease.a")).toBe(true);
    expect(refusedAt({ ease: { a: "cubic-bezier(0.2,0,0,1)" } }, "ease.a")).toBe(true);
    expect(refusedAt({ motion: { a: "-1ms" } }, "motion.a")).toBe(true);
    expect(refusedAt({ opacity: { a: "1.5" } }, "opacity.a")).toBe(true);
    expect(refusedAt({ shift: { a: "8px" } }, "shift.a")).toBe(true);
    expect(refusedAt({ rotate: { a: "2turn" } }, "rotate.a")).toBe(true);
  });

  test("an `opacity` is accepted exactly from 0 to 1 and a `rotate` in turns exactly from -1 to 1 (property)", () => {
    fc.assert(
      fc.property(fc.integer({ min: -400, max: 400 }), (n) => {
        const v = n / 100;
        expect(accepted({ opacity: { a: String(v) } })).toBe(v >= 0 && v <= 1);
        expect(accepted({ rotate: { a: `${v}turn` } })).toBe(v >= -1 && v <= 1);
      }),
      { seed: SEED, numRuns: 200 },
    );
  });

  test("a `motion` is accepted as `<n>ms` or `<n>s` from 0 and refused when negative (property)", () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 5000 }), fc.constantFrom("ms", "s"), (n, unit) => {
        expect(accepted({ motion: { a: `${n}${unit}` } })).toBe(true);
        expect(refusedAt({ motion: { a: `-${n + 1}${unit}` } }, "motion.a")).toBe(true);
      }),
      { seed: SEED, numRuns: 100 },
    );
  });
});
