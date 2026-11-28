// Spec: k.values, clause "`themes: { calm: { motion: { b: '400ms' }, shift: { down: '0 2px' } } }` over the tokens above is accepted and the `keel.theme` layer's `:root[data-k-theme=\"calm\"]` rule declares `--k-motion-b:400ms` and `--k-shift-down:0 2px`; `themes: { a: { keyframes: {} } }` and `themes: { a: { view: {} } }` each fail `TokenSchema`, one E1807 in `tokens.ts`."
// Seed: 1337 (one property over theme names).
// Assumed: "the `keel.theme` layer" is read from the compiled CSS file as `@layer keel.theme{...}` holding the rule `:root[data-k-theme="calm"]`; "one E1807 in `tokens.ts`" is asserted as the `TokenSchema` failure the library gives (the CLI half, the code E1807 itself, is the neighbouring token-values case's).
import fc from "fast-check";
import { describe, expect, test } from "vitest";
import { SEED, accepted, css, declares, rulesOf } from "./motion-support.ts";

const base = {
  opacity: { 0: "0", 1: "1" },
  shift: { down: "0 8px" },
  motion: { a: "100ms", b: "200ms" },
  keyframes: { fade: { from: { opacity: "0" } } },
};
const calm = { ...base, themes: { calm: { motion: { b: "400ms" }, shift: { down: "0 2px" } } } };

describe("k.values: themes over motion tokens", () => {
  test("`themes: { calm: { motion, shift } }` is accepted", () => {
    expect(accepted(calm)).toBe(true);
  });

  test('the `keel.theme` layer\'s `:root[data-k-theme="calm"]` rule declares `--k-motion-b:400ms` and `--k-shift-down:0 2px`', () => {
    const c = css(calm).css;
    expect(c).toContain("@layer keel.theme");
    const rules = rulesOf(c, (s) => s === ':root[data-k-theme="calm"]');
    expect(rules.length).toBeGreaterThan(0);
    expect(rules.some((r) => r.within.some((w) => w.startsWith("@layer keel.theme")))).toBe(true);
    expect(declares(c, ':root[data-k-theme="calm"]', "--k-motion-b:400ms")).toBe(true);
    expect(declares(c, ':root[data-k-theme="calm"]', "--k-shift-down:0 2px")).toBe(true);
  });

  test("`themes: { a: { keyframes: {} } }` and `themes: { a: { view: {} } }` each fail `TokenSchema`", () => {
    expect(accepted({ ...base, themes: { a: { keyframes: {} } } })).toBe(false);
    expect(accepted({ ...base, themes: { a: { view: {} } } })).toBe(false);
  });

  test("a theme's value for any motion token name the top level holds is declared in its rule (property)", () => {
    fc.assert(
      fc.property(fc.constantFrom("a", "b"), fc.integer({ min: 1, max: 3000 }), (name, ms) => {
        const t = { ...base, themes: { calm: { motion: { [name]: `${ms}ms` } } } };
        expect(accepted(t)).toBe(true);
        expect(declares(css(t).css, ':root[data-k-theme="calm"]', `--k-motion-${name}:${ms}ms`)).toBe(true);
      }),
      { seed: SEED, numRuns: 40 },
    );
  });
});
