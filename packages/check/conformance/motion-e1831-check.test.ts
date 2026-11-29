// Spec: k.head, clause "One value on two elements of one render is E1831 in dev and in the harness, and at `pnpm keel check` when both are literals of one file; elsewhere the platform skips the transition and the navigation commits as a cut."
// Spec: k.aria, clause "E1831 `share \"<value>\" on two elements: <id>, <id>; give each its own value`."
// Seed: 1337 (property over the share value's form).
// Assumed: `view.share` is in the tokens (`share` with none is E1801); the two ids are the elements' `id` props, in source order.
import fc from "fast-check";
import { describe, expect, test } from "vitest";
import { SEED, diagnosticsOf, page, tokensWith } from "./motion-support.ts";

const tokens = tokensWith({
  ease: { out: "cubic-bezier(0.2, 0, 0, 1)" },
  motion: { d: "200ms" },
  view: { share: { duration: "d", ease: "out" } },
});
const two = (a: string, b: string): string =>
  page(`<Box id="root"><Box id="first" share=${a}>a</Box><Box id="second" share=${b}>b</Box></Box>`);

describe("k.head Page transitions: E1831 at `keel check`", () => {
  test('`share="hero"` on two literal elements of one file is one E1831 `share "hero" on two elements: first, second; give each its own value`', () => {
    expect(diagnosticsOf(two('"hero"', '"hero"'), tokens, "E1831").map((d) => d.message)).toEqual([
      'share "hero" on two elements: first, second; give each its own value',
    ]);
  });

  test("two literal elements with different values, and one element with a value, give none", () => {
    expect(diagnosticsOf(two('"hero"', '"other"'), tokens, "E1831")).toEqual([]);
    expect(diagnosticsOf(page('<Box id="root"><Box id="first" share="hero">a</Box></Box>'), tokens, "E1831")).toEqual(
      [],
    );
  });

  test("the same value on two elements is E1831 exactly when it is a literal on both (property over the value)", () => {
    const value = fc.stringMatching(/^[a-z][A-Za-z0-9.-]{0,20}$/);
    fc.assert(
      fc.property(value, value, (a, b) => {
        expect(diagnosticsOf(two(`"${a}"`, `"${b}"`), tokens, "E1831").length).toBe(a === b ? 1 : 0);
      }),
      { seed: SEED, numRuns: 50 },
    );
  });

  test("a value that is not a literal on both elements is none (the platform skips the transition at run time)", () => {
    expect(diagnosticsOf(two("{name}", "{name}"), tokens, "E1831")).toEqual([]);
  });
});
