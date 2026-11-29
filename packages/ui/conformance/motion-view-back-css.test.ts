// k.head, Page transitions: "The CSS holds `::view-transition-old(root)` and `::view-transition-new(root)` rules with `view.page`'s duration and ease and, with `out` and `in`, their keyframes (`back`'s under `:root:active-view-transition-type(back)`, on a move to an earlier entry, typed `back`; ...)"
// Seed: 1337 (property over which keyframes `back` names).
// Read as: a rule whose selector is `:root:active-view-transition-type(back)` followed by the pseudo-element declares `back.out`'s keyframes on
// `::view-transition-old(root)` and `back.in`'s on `::view-transition-new(root)`, through `--k-keyframes-<name>` as `page`'s own rules do
// (motion-keyframes-css.test.ts). The `types` fallback and the type a move back carries are motion-browser-transitions.test.ts in @keel/router.
import fc from "fast-check";
import { describe, expect, test } from "vitest";
import { SEED, css, rulesOf, withBrand } from "./motion-support.ts";

const tokens = (back: { out: string; in: string }) =>
  withBrand({
    opacity: { 0: "0", 1: "1" },
    ease: { out: "cubic-bezier(0.2, 0, 0, 1)" },
    keyframes: { fade: { to: { opacity: "0" } }, rise: { from: { opacity: "0" } }, sink: { to: { opacity: "0" } } },
    view: { page: { duration: "fast", ease: "out", out: "fade", in: "rise", back } },
  });
const BACK = ":root:active-view-transition-type(back)";
const backDecls = (c: string, pseudo: string): string[] =>
  rulesOf(c, (s) => s.startsWith(BACK) && s.endsWith(pseudo)).flatMap((r) => r.body.split(";"));

describe("k.head Page transitions: the back rules", () => {
  test("with `back: { out: 'sink', in: 'fade' }`, rules under `:root:active-view-transition-type(back)` declare `animation-name:var(--k-keyframes-sink)` on `::view-transition-old(root)` and `var(--k-keyframes-fade)` on `::view-transition-new(root)`", () => {
    const c = css(tokens({ out: "sink", in: "fade" })).css;
    expect(backDecls(c, "::view-transition-old(root)")).toContain("animation-name:var(--k-keyframes-sink)");
    expect(backDecls(c, "::view-transition-new(root)")).toContain("animation-name:var(--k-keyframes-fade)");
  });

  test("the back rules name whichever keyframes `back` names (property)", () => {
    const name = fc.constantFrom("fade", "rise", "sink");
    fc.assert(
      fc.property(name, name, (out, inn) => {
        const c = css(tokens({ out, in: inn })).css;
        expect(backDecls(c, "::view-transition-old(root)")).toContain(`animation-name:var(--k-keyframes-${out})`);
        expect(backDecls(c, "::view-transition-new(root)")).toContain(`animation-name:var(--k-keyframes-${inn})`);
      }),
      { seed: SEED, numRuns: 9 },
    );
  });
});
