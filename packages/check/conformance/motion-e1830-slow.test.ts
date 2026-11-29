// k.motion-rules, clause "E1830: a flash. Over one iteration's frame pairs in offset order (with `from` at 0%, `to` at 100%, the frames written, and the last back to the first when it repeats without `alternate`), a change is a pair whose `bg` luminances differ by 0.1 or more (an overlay's is its value composited over each of its `over` colors, in each scheme, as k.values judges contrast) with the darker below 0.8, or whose `opacity` differs by 0.5 or more; flashes per second are changes ÷ 2 ÷ duration. Over 3, playing at least 1 s, is E1830 `animation \"<name>\" flashes <n> times a second; at most 3: slow \"<duration>\" to <ms>ms or more`, `<ms>` the least that passes. The `reduced` form is judged too, at reduced values."
// Seed: 1337 (property over the duration in ms).
// Assumed: `blink` (`from` `text`, `to` `surface`, repeating) has two changes per iteration, so a duration `d` ms flashes 1000/d times a second and the least duration that passes is 334ms; the message's `<n>` is not asserted for the reduced form.
import fc from "fast-check";
import { describe, expect, test } from "vitest";
import { SEED, diagnosticsOf, page, tokensWith } from "./motion-support.ts";

const use = (extra = ""): string =>
  page(
    `<Box animate={{ name: 'blink', duration: 'd', ease: 'out', iterations: 'infinite'${extra} }} paused={stopped}>x</Box>`,
  );
const tokens = (d: unknown, keyframes: Record<string, unknown>) =>
  tokensWith({ ease: { out: "cubic-bezier(0.2, 0, 0, 1)" }, motion: { d }, keyframes });
const blink = { from: { bg: "text" }, to: { bg: "surface" } };

describe("k.motion-rules Checks: E1830 names the duration that passes", () => {
  test('an infinite `blink` of `d` ms is E1830 exactly when 1000 / d is over 3, and its message ends `slow "d" to 334ms or more` (property)', () => {
    fc.assert(
      fc.property(fc.integer({ min: 50, max: 800 }), (ms) => {
        const d = diagnosticsOf(use(), tokens(`${ms}ms`, { blink }), "E1830");
        if (1000 / ms > 3) {
          expect(d).toHaveLength(1);
          expect(d[0]?.message.endsWith('; at most 3: slow "d" to 334ms or more')).toBe(true);
        } else expect(d).toEqual([]);
      }),
      { seed: SEED, numRuns: 100 },
    );
  });

  test("the `reduced` form is judged at reduced values: `blink` at `1000ms` is none, but with `reduced: 'quick'` and `d` reduced to `100ms` it is one E1830", () => {
    const withReduced = tokens(
      { full: "1000ms", reduced: "100ms" },
      { blink: { ...blink, reduced: "quick" }, quick: blink },
    );
    expect(diagnosticsOf(use(), tokens("1000ms", { blink }), "E1830")).toEqual([]);
    expect(diagnosticsOf(use(), withReduced, "E1830")).toHaveLength(1);
  });

  test("with `reduced: 'none'` (the default) the `reduced` values are not judged", () => {
    expect(diagnosticsOf(use(), tokens({ full: "1000ms", reduced: "100ms" }, { blink }), "E1830")).toEqual([]);
  });
});
