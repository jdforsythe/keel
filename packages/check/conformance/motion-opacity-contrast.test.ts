// Spec: k.values, clause "With `brandTokens` and `opacity: { dim: '0.5', soft: '0.7' }`, `<Box bg=\"surface\"><Text fg=\"text\" opacity=\"dim\">x</Text></Box>` reports one E1804 whose message holds `3.31:1`, and with `opacity=\"soft\"` none."
// Seed: 1337 (a property over the opacity at rest: the ratio never rises as the opacity falls).
// "Reports one E1804 whose message holds `3.31:1`" is read as `keel check`'s diagnostic with that ratio in its message; the ratio of each opacity is computed in the test only for the property's monotonicity, not asserted to the digit but for the spec's own `3.31:1`.
import fc from "fast-check";
import { describe, expect, test } from "vitest";
import { SEED, diagnosticsOf, page, tokensWith } from "./motion-support.ts";

const ratioIn = (message: string): number => Number(/(\d+(?:\.\d+)?):1/.exec(message)?.[1] ?? Number.NaN);
const src = (opacity: string): string => page(`<Box bg="surface"><Text fg="text" opacity="${opacity}">x</Text></Box>`);

describe("k.values Contrast: an element's opacity at rest", () => {
  const tokens = tokensWith({ opacity: { dim: "0.5", soft: "0.7" } });

  test('`opacity="dim"` reports one E1804 whose message holds `3.31:1`', () => {
    const d = diagnosticsOf(src("dim"), tokens, "E1804");
    expect(d).toHaveLength(1);
    expect(d[0]?.message).toContain("3.31:1");
  });

  test('`opacity="soft"` reports none', () => {
    expect(diagnosticsOf(src("soft"), tokens, "E1804")).toEqual([]);
  });

  test("a lower opacity at rest never gives a higher ratio than a higher one (property)", () => {
    fc.assert(
      fc.property(fc.integer({ min: 5, max: 60 }), fc.integer({ min: 1, max: 30 }), (lo, gap) => {
        const t = tokensWith({ opacity: { lo: String(lo / 100), hi: String((lo + gap) / 100) } });
        const a = diagnosticsOf(src("lo"), t, "E1804")[0];
        const b = diagnosticsOf(src("hi"), t, "E1804")[0];
        if (a !== undefined && b !== undefined) expect(ratioIn(a.message)).toBeLessThanOrEqual(ratioIn(b.message));
        if (a === undefined) expect(b).toBeUndefined();
      }),
      { seed: SEED, numRuns: 40 },
    );
  });
});
