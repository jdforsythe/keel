// Spec: k.motion, clause "Reduced motion is `@media (prefers-reduced-motion: reduce)` and `:root[data-k-motion=\"reduce\"]` (Choice); a theme's motion values take their `reduced` the same way inside its layer."
// Seed: 1337 (property over the theme's full and reduced values).
// Assumed: "inside its layer" is a rule within `@layer keel.theme` and within `@media (prefers-reduced-motion: reduce)` whose selector is `:root[data-k-theme="calm"]`; the spec names no selector for the attribute form of a theme's reduced values, so only the media form is asserted.
import fc from "fast-check";
import { describe, expect, test } from "vitest";
import { SEED, css, rulesOf } from "./motion-support.ts";

const MQ = (w: string): boolean => w.replace(/\s/g, "") === "@media(prefers-reduced-motion:reduce)";
const inThemeReduced = (c: string, decl: string): boolean =>
  rulesOf(c, (s) => s === ':root[data-k-theme="calm"]').some(
    (r) =>
      r.within.some((w) => w.startsWith("@layer keel.theme")) && r.within.some(MQ) && r.body.split(";").includes(decl),
  );
const tokens = (b: unknown) => ({ motion: { b: "200ms" }, themes: { calm: { motion: { b } } } });

describe("k.motion CSS: a theme's motion values under reduced motion", () => {
  test("a theme's `{ full: '400ms', reduced: '100ms' }` takes `--k-motion-b:100ms` under reduced motion inside the `keel.theme` layer", () => {
    expect(inThemeReduced(css(tokens({ full: "400ms", reduced: "100ms" })).css, "--k-motion-b:100ms")).toBe(true);
  });

  test("a theme's one value `400ms` takes `--k-motion-b:0ms` under reduced motion inside the `keel.theme` layer", () => {
    expect(inThemeReduced(css(tokens("400ms")).css, "--k-motion-b:0ms")).toBe(true);
  });

  test("for any pair, the theme's reduced block declares its `reduced` (property)", () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 3000 }), fc.integer({ min: 0, max: 3000 }), (full, reduced) => {
        const c = css(tokens({ full: `${full}ms`, reduced: `${reduced}ms` })).css;
        expect(inThemeReduced(c, `--k-motion-b:${reduced}ms`)).toBe(true);
      }),
      { seed: SEED, numRuns: 40 },
    );
  });
});
