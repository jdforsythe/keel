// k.motion-rules, Checks: "judge the props of k.aria Motion and `animate`, at a use (and of the look a `look=\"<name>\"` string attribute names) and in the render check"
// Seed: 1337 (property over the iteration counts a look's `animate` writes).
// Built as motion-checks.test.ts judges a use: `check()` over one page with the tokens as an artifact. The look `spinning` holds the `animate` of the E1828 clause
// (`spin`, `fast`, `'infinite'`), the look `lifting` the `transition` of the E1829 clause (`shift` over `lift`, reduced `150ms`); a `Box` writing only
// `look="<name>"` is judged as if it wrote them. Only the string attribute form is named, so no case is written for a look given as an expression.
import fc from "fast-check";
import { describe, expect, test } from "vitest";
import { SEED, diagnosticsOf, page, tokensWith } from "./motion-support.ts";

const tokens = (animate: Readonly<Record<string, unknown>>) =>
  tokensWith({
    rotate: { full: "1turn" },
    shift: { up: "0 -4px" },
    ease: { out: "cubic-bezier(0.2, 0, 0, 1)" },
    motion: { fast: "120ms", lift: { full: "200ms", reduced: "150ms" } },
    keyframes: { spin: { to: { rotate: "full" } } },
    look: {
      spinning: { animate: { name: "spin", duration: "fast", ease: "out", ...animate } },
      lifting: { transition: { props: ["shift"], duration: "lift", ease: "out" } },
    },
  });

describe("k.motion-rules Checks: the look a `look` string attribute names", () => {
  test('`<Box look="spinning">` whose look\'s `animate` plays without end is one E1828 `animation "spin" plays without end with no paused control`', () => {
    expect(
      diagnosticsOf(page('<Box look="spinning">x</Box>'), tokens({ iterations: "infinite" }), "E1828").map(
        (d) => d.message,
      ),
    ).toEqual(['animation "spin" plays without end with no paused control']);
  });

  test('with `paused={stopped}`, `stopped` a signal, `<Box look="spinning">` is none', () => {
    expect(
      diagnosticsOf(page('<Box look="spinning" paused={stopped}>x</Box>'), tokens({ iterations: "infinite" }), "E1828"),
    ).toEqual([]);
  });

  test('`<Box look="lifting">` whose look\'s `transition` moves `shift` over a `reduced` of `150ms` is one E1829', () => {
    expect(diagnosticsOf(page('<Box look="lifting">x</Box>'), tokens({}), "E1829").map((d) => d.message)).toEqual([
      'shift moves for 150ms under reduced motion; give "lift" reduced 0ms',
    ]);
  });

  test("a look's `animate` is E1828 at the use exactly when `iterations` times 120 ms is over 5,000 ms (property)", () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 100 }), (n) => {
        const got = diagnosticsOf(page('<Box look="spinning">x</Box>'), tokens({ iterations: n }), "E1828").length;
        expect(got).toBe(n * 120 > 5000 ? 1 : 0);
      }),
      { seed: SEED, numRuns: 30 },
    );
  });
});
