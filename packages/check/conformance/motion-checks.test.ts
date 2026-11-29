// Spec: k.motion-rules, clause "With `brandTokens`, `rotate: { full: '1turn' }`, `ease: { out: 'cubic-bezier(0.2, 0, 0, 1)' }` and keyframes `spin` (`to: { rotate: 'full' }`), `<Box animate={{ name: 'spin', duration: 'fast', ease: 'out', iterations: 'infinite' }}>` is one E1828 with message `animation \"spin\" plays without end with no paused control`; with `paused={stopped}`, `stopped` a signal, there is none and the element has class `k-paused` exactly while `stopped` is true; with `paused={false}` there is one E1828; `iterations: 30` (3,600 ms at `fast`'s `120ms`) is none, and `iterations: 50` is one E1828 whose message holds `plays 6 s`."
// Spec: k.motion-rules, clause "With `brandTokens`, `shift: { up: '0 -4px' }` and `motion: { lift: { full: '200ms', reduced: '150ms' } }`, `<Box transition={{ props: ['shift'], duration: 'lift', ease: 'out' }}>` is one E1829 with message `shift moves for 150ms under reduced motion; give \"lift\" reduced 0ms`; `props: ['opacity']` with the same duration, and `props: ['shift']` with `duration: 'fast'`, are none."
// Spec: k.motion-rules, clause "With `brandTokens` and keyframes `blink` (`from: { bg: 'text' }`, `to: { bg: 'surface' }`), `animate={{ name: 'blink', duration: 'd', ease: 'out', iterations: 'infinite' }}` on a `Box` with `paused={stopped}`, `stopped` a signal, and `motion: { d: '200ms' }` is one E1830 with message `animation \"blink\" flashes 5 times a second; at most 3: slow \"d\" to 334ms or more`; with `direction: 'alternate'` (2.5 a second) it is none, and with `iterations: 4` (0.8 s) none."
// Spec: k.motion, clause "`<Box animate={{ name: 'grow', ease: 'out', timeline: 'scroll' }}>` compiles to a rule inside `@supports (animation-timeline: scroll())` declaring `animation-timeline:scroll(root block)` and is no E1828; with `timeline: 'view', range: 'entry'` it declares `animation-timeline:view()` and `animation-range:entry`; `timeline` with `duration` or `iterations` is a type error."
// Seed: 1337 (properties over the iteration counts, whose arithmetic the spec gives).
// "Is one E1828 / E1829 / E1830" is `keel check`'s use-site judgement (k.runtime Motion checks: "at a use and in the render check"); the render-check half is the same judgement on the rendered element and is not repeated. Only the `timeline: 'scroll'` half of the k.aria clause is asserted here: it is no E1828.
// Assumed: `brandTokens` has `fast` as `120ms` (the spec says so) and the colors `text` and `surface`.
import fc from "fast-check";
import { describe, expect, test } from "vitest";
import { SEED, diagnosticsOf, page, tokensWith } from "./motion-support.ts";

const spin = tokensWith({
  rotate: { full: "1turn" },
  ease: { out: "cubic-bezier(0.2, 0, 0, 1)" },
  keyframes: { spin: { to: { rotate: "full" } } },
});
const animate = (extra: string, paused = ""): string =>
  page(`<Box animate={{ name: 'spin', duration: 'fast', ease: 'out', ${extra} }}${paused}>x</Box>`);

describe("k.runtime Motion checks: E1828", () => {
  test("`iterations: 'infinite'` with no `paused` is one E1828 `animation \"spin\" plays without end with no paused control`", () => {
    expect(diagnosticsOf(animate("iterations: 'infinite'"), spin, "E1828").map((d) => d.message)).toEqual([
      'animation "spin" plays without end with no paused control',
    ]);
  });

  test("`paused={stopped}`, `stopped` a signal, gives none; `paused={false}` gives one", () => {
    expect(diagnosticsOf(animate("iterations: 'infinite'", " paused={stopped}"), spin, "E1828")).toEqual([]);
    expect(diagnosticsOf(animate("iterations: 'infinite'", " paused={false}"), spin, "E1828")).toHaveLength(1);
  });

  test("`iterations: 30` (3,600 ms at `fast`'s `120ms`) is none, and `iterations: 50` is one E1828 whose message holds `plays 6 s`", () => {
    expect(diagnosticsOf(animate("iterations: 30"), spin, "E1828")).toEqual([]);
    const d = diagnosticsOf(animate("iterations: 50"), spin, "E1828");
    expect(d).toHaveLength(1);
    expect(d[0]?.message).toContain("plays 6 s");
  });

  test("an animation with no timeline is E1828 exactly when `iterations` times 120 ms is over 5,000 ms (property)", () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 100 }), (n) => {
        const got = diagnosticsOf(animate(`iterations: ${n}`), spin, "E1828").length;
        expect(got).toBe(n * 120 > 5000 ? 1 : 0);
      }),
      { seed: SEED, numRuns: 100 },
    );
  });

  test("`animate={{ name: 'grow', ease: 'out', timeline: 'scroll' }}` is no E1828", () => {
    const t = tokensWith({
      ease: { out: "cubic-bezier(0.2, 0, 0, 1)" },
      opacity: { 0: "0", 1: "1" },
      keyframes: { grow: { from: { opacity: "0" }, to: { opacity: "1" } } },
    });
    expect(
      diagnosticsOf(page("<Box animate={{ name: 'grow', ease: 'out', timeline: 'scroll' }}>x</Box>"), t, "E1828"),
    ).toEqual([]);
  });
});

describe("k.runtime Motion checks: E1829", () => {
  const lift = tokensWith({
    shift: { up: "0 -4px" },
    ease: { out: "cubic-bezier(0.2, 0, 0, 1)" },
    motion: { lift: { full: "200ms", reduced: "150ms" } },
  });
  const tr = (props: string, duration: string): string =>
    page(`<Box transition={{ props: [${props}], duration: '${duration}', ease: 'out' }}>x</Box>`);

  test("`props: ['shift']` with a `lift` whose `reduced` is `150ms` is one E1829 `shift moves for 150ms under reduced motion; give \"lift\" reduced 0ms`", () => {
    expect(diagnosticsOf(tr("'shift'", "lift"), lift, "E1829").map((d) => d.message)).toEqual([
      'shift moves for 150ms under reduced motion; give "lift" reduced 0ms',
    ]);
  });

  test("`props: ['opacity']` with the same duration, and `props: ['shift']` with `duration: 'fast'`, are none", () => {
    expect(diagnosticsOf(tr("'opacity'", "lift"), lift, "E1829")).toEqual([]);
    expect(diagnosticsOf(tr("'shift'", "fast"), lift, "E1829")).toEqual([]);
  });

  test("any of `shift`, `scale`, `rotate` with a `reduced` above `0ms` is one E1829, and with `0ms` none (property)", () => {
    const t = (reduced: string) =>
      tokensWith({
        shift: { up: "0 -4px" },
        scale: { big: "2" },
        rotate: { half: "0.5turn" },
        ease: { out: "cubic-bezier(0.2, 0, 0, 1)" },
        motion: { lift: { full: "200ms", reduced } },
      });
    fc.assert(
      fc.property(fc.constantFrom("shift", "scale", "rotate"), fc.integer({ min: 1, max: 200 }), (prop, ms) => {
        expect(diagnosticsOf(tr(`'${prop}'`, "lift"), t(`${ms}ms`), "E1829")).toHaveLength(1);
        expect(diagnosticsOf(tr(`'${prop}'`, "lift"), t("0ms"), "E1829")).toEqual([]);
      }),
      { seed: SEED, numRuns: 40 },
    );
  });
});

describe("k.runtime Motion checks: E1830", () => {
  const blink = tokensWith({
    ease: { out: "cubic-bezier(0.2, 0, 0, 1)" },
    motion: { d: "200ms" },
    keyframes: { blink: { from: { bg: "text" }, to: { bg: "surface" } } },
  });
  const use = (extra: string): string =>
    page(`<Box animate={{ name: 'blink', duration: 'd', ease: 'out', ${extra} }} paused={stopped}>x</Box>`);

  test('`iterations: \'infinite\'` at `200ms` is one E1830 `animation "blink" flashes 5 times a second; at most 3: slow "d" to 334ms or more`', () => {
    expect(diagnosticsOf(use("iterations: 'infinite'"), blink, "E1830").map((d) => d.message)).toEqual([
      'animation "blink" flashes 5 times a second; at most 3: slow "d" to 334ms or more',
    ]);
  });

  test("`direction: 'alternate'` (2.5 a second) is none, and `iterations: 4` (0.8 s) is none", () => {
    expect(diagnosticsOf(use("iterations: 'infinite', direction: 'alternate'"), blink, "E1830")).toEqual([]);
    expect(diagnosticsOf(use("iterations: 4"), blink, "E1830")).toEqual([]);
  });
});
