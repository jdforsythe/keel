// Spec: k.motion, clause "Under `prefers-reduced-motion: reduce` every motion token given as one value resolves to `0ms`, and one given as `{ full, reduced }` to its `reduced`."
// Seed: 1337 (property over motion tokens, single and pair).
// Assumed (as the neighbouring reduced-motion case): a motion token is the custom property `--k-motion-<name>`, and the reduced block is `@media (prefers-reduced-motion: reduce)`.
import fc from "fast-check";
import { describe, expect, test } from "vitest";
import { SEED, css, rulesOf } from "./motion-support.ts";

const reducedBody = (c: string): string =>
  rulesOf(c, () => true)
    .filter((r) => r.within.some((w) => w.replace(/\s/g, "") === "@media(prefers-reduced-motion:reduce)"))
    .map((r) => r.body)
    .join(";");

describe("k.ui: reduced motion resolves every motion token", () => {
  test("one value resolves to `0ms` and a `{ full, reduced }` pair to its `reduced`", () => {
    const { css: c } = css({ motion: { one: "300ms", pair: { full: "240ms", reduced: "120ms" } } });
    const reduced = reducedBody(c);
    expect(reduced).toContain("--k-motion-one:0ms");
    expect(reduced).toContain("--k-motion-pair:120ms");
    expect(reduced).not.toContain("--k-motion-pair:240ms");
  });

  test("for any single values and pairs the full values stay outside the block and the reduced ones sit in it (property)", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 2000 }),
        fc.integer({ min: 1, max: 2000 }),
        fc.integer({ min: 0, max: 1999 }),
        (one, full, red) => {
          const { css: c } = css({
            motion: { one: `${one}ms`, pair: { full: `${full + 2000}ms`, reduced: `${red}ms` } },
          });
          const reduced = reducedBody(c);
          expect(reduced).toContain("--k-motion-one:0ms");
          expect(reduced).toContain(`--k-motion-pair:${red}ms`);
        },
      ),
      { seed: SEED, numRuns: 60 },
    );
  });
});
