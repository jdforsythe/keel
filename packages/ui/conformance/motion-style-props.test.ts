// Spec: k.aria, clause "With `brandTokens` and `scale: { press: '0.97' }`, `ease: { out: 'cubic-bezier(0.2, 0, 0, 1)' }`, `<Button transition={{ props: ['bg', 'scale'], duration: 'fast', ease: 'out' }} states={{ active: { scale: 'press' } }}>` compiles to one class whose rule declares `transition` with `background-color var(--k-motion-fast) var(--k-ease-out)` and `scale var(--k-motion-fast) var(--k-ease-out)`, and a rule under `:active` declaring `scale:var(--k-scale-press)`; `props: ['w']` is a type error and, without types, one E1827 with message `transition on w lays out the page each frame; animate shift or scale`."
// Spec: k.motion, clause "`<Box animate={{ name: 'grow', ease: 'out', timeline: 'scroll' }}>` compiles to a rule inside `@supports (animation-timeline: scroll())` declaring `animation-timeline:scroll(root block)` and is no E1828; with `timeline: 'view', range: 'entry'` it declares `animation-timeline:view()` and `animation-range:entry`; `timeline` with `duration` or `iterations` is a type error."
// Spec: k.aria, clause "With `opacity: { dim: '0.6' }`, `<Box opacity=\"dim\" states={{ hover: { opacity: '1' } }}>`, given `1: '1'`, has rules declaring `opacity:var(--k-opacity-dim)` and, under `:hover`, `opacity:var(--k-opacity-1)`; an `opacity` or `shift` token the tokens lack is E1801."
// Seed: 1337 (properties over the iteration count, the timeline and the range).
// Assumed (the spec names no entry shape): a usage is `{ props, state? }` to `compileStyles` as the neighbouring cases give it, with `transition` and `animate` objects as the props the element takes; "one class" is the one class of the usage's list that holds the rule.
// The type-error halves ("`props: ['w']`", "`timeline` with `duration` or `iterations`") are in motion-negative-types.test-d.ts; the E1827 run-time half is packages/check/conformance/motion-e1827.test.ts.
// "Is no E1828" is asserted in packages/check/conformance/motion-checks.test.ts (E1828 is judged by `keel check`).
import fc from "fast-check";
import { describe, expect, test } from "vitest";
import { norm } from "./fixtures.ts";
import { SEED, css, rulesOf, withBrand } from "./motion-support.ts";

const rulesFor = (c: string, classes: readonly string[]) =>
  rulesOf(c, (s) => classes.some((k) => s === `.${k}` || s.startsWith(`.${k}:`)));

describe("k.aria Motion: transition", () => {
  const tokens = withBrand({ scale: { press: "0.97" }, ease: { out: "cubic-bezier(0.2, 0, 0, 1)" } });
  const tr = { props: ["bg", "scale"], duration: "fast", ease: "out" };

  test("`transition={{ props: ['bg', 'scale'], duration: 'fast', ease: 'out' }}` compiles to one class whose rule declares `transition` with `background-color` and `scale`, each with `var(--k-motion-fast) var(--k-ease-out)`", () => {
    const { classes, css: c } = css(tokens, [{ props: { transition: tr } }]);
    const own = classes[0] ?? [];
    const rules = rulesFor(c, own).filter((r) => r.body.includes("transition:"));
    expect(rules).toHaveLength(1);
    const body = rules[0]?.body ?? "";
    // `css` normalizes; the spec's text is normalized the same way, so `) var(` and `)var(`, one CSS value, both match.
    expect(body).toContain(norm("background-color var(--k-motion-fast) var(--k-ease-out)"));
    expect(body).toContain(norm("scale var(--k-motion-fast) var(--k-ease-out)"));
  });

  test("`states={{ active: { scale: 'press' } }}` has a rule under `:active` declaring `scale:var(--k-scale-press)`", () => {
    const { classes, css: c } = css(tokens, [{ props: { scale: "press" }, state: "active" }]);
    const rules = rulesFor(c, classes[0] ?? []).filter((r) => r.selector.includes(":active"));
    expect(rules.some((r) => r.body.split(";").includes("scale:var(--k-scale-press)"))).toBe(true);
  });

  test("a `transition` lists a declaration for each of its 1 to 9 props, whatever their order (property)", () => {
    const names = ["opacity", "shift", "scale", "rotate", "bg", "fg", "shadow", "radius", "border"];
    fc.assert(
      fc.property(fc.uniqueArray(fc.constantFrom(...names), { minLength: 1, maxLength: 9 }), (props) => {
        const { classes, css: c } = css(tokens, [{ props: { transition: { ...tr, props } } }]);
        const body = rulesFor(c, classes[0] ?? [])
          .map((r) => r.body)
          .join(";");
        const decl = body.split("transition:")[1] ?? "";
        expect(decl.split(",")).toHaveLength(props.length);
      }),
      { seed: SEED, numRuns: 60 },
    );
  });
});

describe("k.aria Motion: animate with a timeline", () => {
  const tokens = withBrand({
    ease: { out: "cubic-bezier(0.2, 0, 0, 1)" },
    keyframes: { grow: { from: { opacity: "0" }, to: { opacity: "1" } } },
    opacity: { 0: "0", 1: "1" },
  });
  const within = (c: string, decl: string): boolean =>
    rulesOf(c, () => true).some(
      (r) =>
        r.within.some((w) => w.replace(/\s/g, "") === "@supports(animation-timeline:scroll())") &&
        r.body.split(";").includes(decl),
    );

  test("`timeline: 'scroll'` compiles to a rule inside `@supports (animation-timeline: scroll())` declaring `animation-timeline:scroll(root block)`", () => {
    const { css: c } = css(tokens, [{ props: { animate: { name: "grow", ease: "out", timeline: "scroll" } } }]);
    expect(within(c, "animation-timeline:scroll(root block)")).toBe(true);
  });

  test("`timeline: 'view', range: 'entry'` declares `animation-timeline:view()` and `animation-range:entry`", () => {
    const { css: c } = css(tokens, [
      { props: { animate: { name: "grow", ease: "out", timeline: "view", range: "entry" } } },
    ]);
    expect(within(c, "animation-timeline:view()")).toBe(true);
    expect(within(c, "animation-range:entry")).toBe(true);
  });

  test("a time-driven `animate` declares `animation` with `animation-name:var(--k-keyframes-grow)` and no `animation-timeline` (property over iterations)", () => {
    fc.assert(
      fc.property(fc.oneof(fc.integer({ min: 1, max: 100 }), fc.constant("infinite")), (iterations) => {
        const { classes, css: c } = css(tokens, [
          { props: { animate: { name: "grow", duration: "fast", ease: "out", iterations } } },
        ]);
        const body = rulesFor(c, classes[0] ?? [])
          .map((r) => r.body)
          .join(";");
        expect(body).toContain("animation-name:var(--k-keyframes-grow)");
        expect(body).not.toContain("animation-timeline");
      }),
      { seed: SEED, numRuns: 40 },
    );
  });
});

describe("k.aria Motion: opacity", () => {
  test('`opacity="dim"` has a rule declaring `opacity:var(--k-opacity-dim)` and, under `:hover`, `opacity:var(--k-opacity-1)`', () => {
    const tokens = withBrand({ opacity: { dim: "0.6", 1: "1" } });
    const base = css(tokens, [{ props: { opacity: "dim" } }]);
    expect(
      rulesFor(base.css, base.classes[0] ?? []).some((r) => r.body.split(";").includes("opacity:var(--k-opacity-dim)")),
    ).toBe(true);
    const hover = css(tokens, [{ props: { opacity: "1" }, state: "hover" }]);
    expect(
      rulesFor(hover.css, hover.classes[0] ?? []).some(
        (r) => r.selector.includes(":hover") && r.body.split(";").includes("opacity:var(--k-opacity-1)"),
      ),
    ).toBe(true);
  });

  test("an `opacity` token the tokens lack is E1801", () => {
    const tokens = withBrand({ opacity: { dim: "0.6", 1: "1" } });
    expect(() => css(tokens, [{ props: { opacity: "nope" } }])).toThrow(expect.objectContaining({ code: "E1801" }));
  });
});
