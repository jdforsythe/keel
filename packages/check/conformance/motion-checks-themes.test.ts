// k.motion-rules, clause "E1828: an `animate` with no `timeline` playing over 5 s (`'infinite'`, or `delay + iterations × duration` over 5,000 ms at full values, at the base values or under any theme) whose element has no `paused` bound to a signal or computed."
// k.motion-rules, clause "E1829: a `transition` listing `shift`, `scale` or `rotate` whose `duration` has a `reduced` above `0ms` at the base values or under any theme: `<prop> moves for <t> under reduced motion; give \"<duration>\" reduced 0ms`."
// Seed: 1337 (properties over the iteration count and the delay).
// Assumed: a theme's `motion` entry is written as the k.motion Conformance clause for themes writes it (`themes: { calm: { motion: { b: '400ms' } } }`), and a `delay` names a `motion` token as `duration` does; `brandTokens` has `fast` as `120ms`.
import fc from "fast-check";
import { describe, expect, test } from "vitest";
import { SEED, diagnosticsOf, page, tokensWith } from "./motion-support.ts";

const spin = (extra: Record<string, unknown> = {}) =>
  tokensWith({
    rotate: { full: "1turn" },
    ease: { out: "cubic-bezier(0.2, 0, 0, 1)" },
    keyframes: { spin: { to: { rotate: "full" } } },
    ...extra,
  });
const animate = (extra: string): string =>
  page(`<Box animate={{ name: 'spin', duration: 'fast', ease: 'out', ${extra} }}>x</Box>`);

describe("k.motion-rules Checks: E1828 counts the delay and judges every theme", () => {
  test("`delay + iterations x duration` over 5,000 ms is one E1828, at most 5,000 ms none (property over iterations, with `delay: 'fast'`)", () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 100 }), (n) => {
        const got = diagnosticsOf(animate(`iterations: ${n}, delay: 'fast'`), spin(), "E1828").length;
        expect(got).toBe(120 + n * 120 > 5000 ? 1 : 0);
      }),
      { seed: SEED, numRuns: 100 },
    );
  });

  test("an `animate` over 5 s only under a theme's values is one E1828, and the same use under no theme's is none", () => {
    const use = animate("iterations: 30");
    expect(diagnosticsOf(use, spin(), "E1828")).toEqual([]);
    const themed = spin({ themes: { calm: { motion: { fast: "400ms" } } } });
    expect(diagnosticsOf(use, themed, "E1828")).toHaveLength(1);
  });
});

describe("k.motion-rules Checks: E1829 judges every theme", () => {
  const tr = page("<Box transition={{ props: ['shift'], duration: 'lift', ease: 'out' }}>x</Box>");
  const base = (extra: Record<string, unknown> = {}) =>
    tokensWith({
      shift: { up: "0 -4px" },
      ease: { out: "cubic-bezier(0.2, 0, 0, 1)" },
      motion: { lift: "200ms" },
      ...extra,
    });

  test("a `shift` transition whose `lift` has no `reduced` at the base values, but `150ms` under a theme, is one E1829 and is none without the theme", () => {
    expect(diagnosticsOf(tr, base(), "E1829")).toEqual([]);
    const themed = base({ themes: { calm: { motion: { lift: { full: "200ms", reduced: "150ms" } } } } });
    expect(diagnosticsOf(tr, themed, "E1829")).toHaveLength(1);
  });
});
