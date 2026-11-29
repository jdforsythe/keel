// k.motion, Animations: "A look's four motion props are its element's classes where it writes none; a `base` set's `transition` and `animate` sit on its role's selector in `keel.base`, and an `enter` or `exit` there fails `TokenSchema` (the runtime plays them from an element's classes)."
// k.motion, Animations: "One class declares, in order, `animation-name:var(--k-keyframes-<name>)`, `animation-timing-function`, `-duration`, `-delay`, `-iteration-count`, `-direction` and `-fill-mode`, so it plays when the class arrives (at load too)"
// Seed: 1337 (properties over which motion props the element writes itself, and over `animate`'s options).
// Assumed (as look-classes.test.ts): a `look` usage is `{ props, look }` to `compileStyles`, its class list the look's classes for every prop the usage does not set, and the
// usage's own; a prop's class is the same whether a look or the element writes it (one atomic class per prop and value, k.ui). The four motion props are `transition`,
// `animate`, `enter` and `exit`. "Its role's selector" for the `button` set is the role class `k-button` (k.ui Base). `-<name>` in the order clause is `animation-<name>`.
import fc from "fast-check";
import { describe, expect, test } from "vitest";
import { baseLayer } from "./base-support.ts";
import { tokens as fixtureTokens, norm } from "./fixtures.ts";
import { SEED, accepted, css, rulesOf } from "./motion-support.ts";

const MOTION = {
  motion: { fast: "120ms", slow: "1000ms" },
  ease: { out: "cubic-bezier(0.2, 0, 0, 1)" },
  opacity: { 0: "0", 1: "1" },
  keyframes: { grow: { from: { opacity: "0" }, to: { opacity: "1" } }, fade: { to: { opacity: "0" } } },
};
const PROPS = {
  transition: { props: ["opacity"], duration: "fast", ease: "out" },
  animate: { name: "grow", duration: "fast", ease: "out" },
  enter: { name: "grow", duration: "fast", ease: "out" },
  exit: { name: "fade", duration: "fast", ease: "out" },
} as const;
type Prop = keyof typeof PROPS;
const NAMES: readonly Prop[] = ["transition", "animate", "enter", "exit"];
const OWN = {
  transition: { props: ["opacity"], duration: "slow", ease: "out" },
  animate: { name: "fade", duration: "slow", ease: "out" },
  enter: { name: "fade", duration: "slow", ease: "out" },
  exit: { name: "grow", duration: "slow", ease: "out" },
} as const;

const tokensWith = (extra: Readonly<Record<string, unknown>>) =>
  JSON.parse(JSON.stringify({ ...fixtureTokens, ...MOTION, ...extra }));
const classesOf = (tokens: unknown, usage: Readonly<Record<string, unknown>>): string[] =>
  [...(css(tokens, [usage]).classes[0] ?? [])].sort();

describe("k.motion Animations: a look's motion props", () => {
  const tokens = tokensWith({ look: { moving: PROPS } });

  test("a look holding `transition`, `animate`, `enter` and `exit` passes `TokenSchema`", () => {
    expect(accepted(tokens)).toBe(true);
  });

  test("an element with that look and no motion props of its own has the classes it would have writing all four itself", () => {
    expect(classesOf(tokens, { props: {}, look: "moving" })).toEqual(classesOf(tokens, { props: PROPS }));
  });

  test("each motion prop the element writes replaces the look's, and the look's others stay (property)", () => {
    fc.assert(
      fc.property(fc.subarray([...NAMES]), (mine) => {
        const own = Object.fromEntries(mine.map((p) => [p, OWN[p]]));
        const expected = Object.fromEntries(NAMES.map((p) => [p, mine.includes(p) ? OWN[p] : PROPS[p]]));
        expect(classesOf(tokens, { props: own, look: "moving" })).toEqual(classesOf(tokens, { props: expected }));
      }),
      { seed: SEED, numRuns: 16 },
    );
  });
});

describe("k.motion Animations: a `base` set's motion props", () => {
  const button = (set: Readonly<Record<string, unknown>>) => tokensWith({ base: { button: set } });

  test("a `base` set's `transition` and `animate` pass `TokenSchema` and sit on its role's selector in `keel.base`", () => {
    const tokens = button({ transition: PROPS.transition, animate: PROPS.animate });
    expect(accepted(tokens)).toBe(true);
    const layer = baseLayer(css(tokens).css) ?? "";
    const rules = rulesOf(layer, (s) => s.includes(".k-button"));
    const decls = rules.flatMap((r) => r.body.split(";"));
    expect(decls.some((d) => d.startsWith("transition:") && d.includes("opacity"))).toBe(true);
    expect(decls).toContain("animation-name:var(--k-keyframes-grow)");
  });

  test("an `enter` in a `base` set fails `TokenSchema`", () => {
    expect(accepted(button({ enter: PROPS.enter }))).toBe(false);
  });

  test("an `exit` in a `base` set fails `TokenSchema`", () => {
    expect(accepted(button({ exit: PROPS.exit }))).toBe(false);
  });
});

describe("k.motion Animations: the animate class's declarations", () => {
  const ORDER = [
    "animation-name",
    "animation-timing-function",
    "animation-duration",
    "animation-delay",
    "animation-iteration-count",
    "animation-direction",
    "animation-fill-mode",
  ];
  const tokens = tokensWith({});

  test("one class declares `animation-name:var(--k-keyframes-<name>)`, `animation-timing-function`, `-duration`, `-delay`, `-iteration-count`, `-direction` and `-fill-mode`, in that order, whatever options are written (property)", () => {
    const options = fc.record(
      {
        delay: fc.constantFrom("fast", "slow"),
        iterations: fc.oneof(fc.integer({ min: 1, max: 100 }), fc.constant("infinite")),
        direction: fc.constantFrom("normal", "reverse", "alternate"),
        fill: fc.constantFrom("none", "forwards", "backwards", "both"),
      },
      { requiredKeys: [] },
    );
    fc.assert(
      fc.property(fc.constantFrom("grow", "fade"), options, (name, extra) => {
        const { classes, css: c } = css(tokens, [
          { props: { animate: { name, duration: "fast", ease: "out", ...extra } } },
        ]);
        const own = classes[0] ?? [];
        const bodies = rulesOf(c, (s) => own.some((k) => s === `.${k}`))
          .map((r) => r.body)
          .filter((b) => b.includes("animation-name:"));
        expect(bodies).toHaveLength(1);
        const props = (bodies[0] ?? "")
          .split(";")
          .filter((d) => d.startsWith("animation-"))
          .map((d) => d.slice(0, d.indexOf(":")));
        expect(props).toEqual(ORDER);
        expect((bodies[0] ?? "").split(";")).toContain(norm(`animation-name:var(--k-keyframes-${name})`));
      }),
      { seed: SEED, numRuns: 40 },
    );
  });
});
