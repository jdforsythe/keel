// Spec: k.compiler, clause "The CSS compiled from tokens holding `opacity: { 0: '0', 1: '1' }`, `shift: { down: '0 8px' }` and `keyframes: { fade: { from: { opacity: '0' } }, rise: { from: { opacity: '0', shift: 'down' }, to: { opacity: '1' }, reduced: 'fade' } }` holds `@keyframes k-rise` whose `from` declares `opacity:var(--k-opacity-0)` and `translate:var(--k-shift-down)`, a `:root` rule declaring `--k-keyframes-rise:k-rise` and `--k-keyframes-fade:k-fade`, and, inside `@media (prefers-reduced-motion: reduce)` and in a `:root[data-k-motion=\"reduce\"]` rule, `--k-keyframes-rise:k-fade` and `--k-keyframes-fade:none`; with `motion: { a: { full: '240ms', reduced: '120ms' }, b: '200ms' }` the `:root` rule declares `--k-motion-a:240ms` and `--k-motion-b:200ms` and both reduced blocks declare `--k-motion-a:120ms` and `--k-motion-b:0ms`."
// Spec: k.head, clause "With `view: { page: { duration: 'fast', ease: 'out', out: 'fade', in: 'rise' } }`, the compiled CSS declares `animation-name:var(--k-keyframes-fade)` on `::view-transition-old(root)` and `var(--k-keyframes-rise)` on `::view-transition-new(root)`, and holds `@view-transition{navigation:auto}` inside `@media (prefers-reduced-motion: no-preference)`; with no `view` group it holds neither."
// Seed: 1337 (property over keyframes names and motion values).
// Assumed: the CSS file is `compileStyles(...).css`, as the neighbouring cases read it; `@keyframes k-rise` holds `from{...}` as written; "both reduced blocks" are the `@media (prefers-reduced-motion: reduce)` block and the `:root[data-k-motion="reduce"]` rule.
// The `view` group's CSS is read from the same file; the pseudo-element selectors are `::view-transition-old(root)` and `::view-transition-new(root)`.
import fc from "fast-check";
import { beforeEach, describe, expect, test } from "vitest";
import { SEED, css, declares, rulesOf } from "./motion-support.ts";

const KF = {
  opacity: { 0: "0", 1: "1" },
  shift: { down: "0 8px" },
  keyframes: {
    fade: { from: { opacity: "0" } },
    rise: { from: { opacity: "0", shift: "down" }, to: { opacity: "1" }, reduced: "fade" },
  },
};
const MQ = (w: string): boolean => w.replace(/\s/g, "") === "@media(prefers-reduced-motion:reduce)";
const inReduced = (c: string, decl: string): boolean =>
  rulesOf(c, () => true).some((r) => r.within.some(MQ) && r.body.split(";").includes(decl));

describe("k.compiler Motion CSS: keyframes and motion tokens", () => {
  let c = "";
  beforeEach(() => {
    c = css(KF).css;
  });

  test("holds `@keyframes k-rise` whose `from` declares `opacity:var(--k-opacity-0)` and `translate:var(--k-shift-down)`", () => {
    const m = /@keyframes k-rise\{from\{([^}]*)\}/.exec(c);
    expect(m).not.toBeNull();
    const decls = (m?.[1] ?? "").split(";");
    expect(decls).toContain("opacity:var(--k-opacity-0)");
    expect(decls).toContain("translate:var(--k-shift-down)");
  });

  test("a `:root` rule declares `--k-keyframes-rise:k-rise` and `--k-keyframes-fade:k-fade`", () => {
    expect(declares(c, ":root", "--k-keyframes-rise:k-rise")).toBe(true);
    expect(declares(c, ":root", "--k-keyframes-fade:k-fade")).toBe(true);
  });

  test('inside `@media (prefers-reduced-motion: reduce)` and in a `:root[data-k-motion="reduce"]` rule, `--k-keyframes-rise:k-fade` and `--k-keyframes-fade:none`', () => {
    expect(inReduced(c, "--k-keyframes-rise:k-fade")).toBe(true);
    expect(inReduced(c, "--k-keyframes-fade:none")).toBe(true);
    expect(declares(c, ':root[data-k-motion="reduce"]', "--k-keyframes-rise:k-fade")).toBe(true);
    expect(declares(c, ':root[data-k-motion="reduce"]', "--k-keyframes-fade:none")).toBe(true);
  });

  test("with `motion: { a: { full: '240ms', reduced: '120ms' }, b: '200ms' }` the `:root` rule declares the full values and both reduced blocks `--k-motion-a:120ms` and `--k-motion-b:0ms`", () => {
    const m = css({ ...KF, motion: { a: { full: "240ms", reduced: "120ms" }, b: "200ms" } }).css;
    expect(declares(m, ":root", "--k-motion-a:240ms")).toBe(true);
    expect(declares(m, ":root", "--k-motion-b:200ms")).toBe(true);
    for (const d of ["--k-motion-a:120ms", "--k-motion-b:0ms"]) {
      expect(inReduced(m, d)).toBe(true);
      expect(declares(m, ':root[data-k-motion="reduce"]', d)).toBe(true);
    }
  });

  test("every keyframes name without a `reduced` is `none` under reduced motion, and names a rule otherwise (property)", () => {
    fc.assert(
      fc.property(fc.uniqueArray(fc.constantFrom("a", "b", "c", "d"), { minLength: 1 }), (names) => {
        const keyframes = Object.fromEntries(names.map((n) => [n, { from: { opacity: "0" } }]));
        const out = css({ opacity: { 0: "0" }, keyframes }).css;
        for (const n of names) {
          expect(out).toContain(`@keyframes k-${n}`);
          expect(declares(out, ":root", `--k-keyframes-${n}:k-${n}`)).toBe(true);
          expect(inReduced(out, `--k-keyframes-${n}:none`)).toBe(true);
        }
      }),
      { seed: SEED, numRuns: 30 },
    );
  });
});

describe("k.head Page transitions: the compiled CSS", () => {
  const view = { page: { duration: "fast", ease: "out", out: "fade", in: "rise" } };
  const tokens = { ...KF, ease: { out: "cubic-bezier(0.2, 0, 0, 1)" }, motion: { fast: "120ms" }, view };

  test("`::view-transition-old(root)` declares `animation-name:var(--k-keyframes-fade)` and `::view-transition-new(root)` `var(--k-keyframes-rise)`", () => {
    const c = css(tokens).css;
    expect(declares(c, "::view-transition-old(root)", "animation-name:var(--k-keyframes-fade)")).toBe(true);
    expect(declares(c, "::view-transition-new(root)", "animation-name:var(--k-keyframes-rise)")).toBe(true);
  });

  test("holds `@view-transition{navigation:auto}` inside `@media (prefers-reduced-motion: no-preference)`", () => {
    const c = css(tokens).css;
    expect(c.replace(/\s/g, "")).toContain(
      "@media(prefers-reduced-motion:no-preference){@view-transition{navigation:auto}}",
    );
  });

  test("with no `view` group it holds neither", () => {
    const c = css({ ...KF, ease: { out: "cubic-bezier(0.2, 0, 0, 1)" }, motion: { fast: "120ms" } }).css;
    expect(c).not.toContain("::view-transition");
    expect(c).not.toContain("@view-transition");
  });
});
