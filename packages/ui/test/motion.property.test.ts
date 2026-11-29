// Motion tokens and props (k.values, k.compiler Motion CSS, k.aria Motion), beyond conformance. Seed 1337.
import { compileStyles } from "@keel/ui/css";
import { TokenSchema } from "@keel/ui/tokens";
import * as fc from "fast-check";
import { describe, expect, it } from "vitest";

const SEED = 1337;
const ok = (t: unknown): boolean => TokenSchema.parse(t).ok;
const css = (tokens: unknown, usages: unknown[] = []): string =>
  compileStyles(JSON.parse(JSON.stringify({ tokens, usages }))).css;
const base = {
  motion: { fast: "120ms", step: "40ms" },
  ease: { out: "ease-out" },
  opacity: { 0: "0" },
  keyframes: { fade: { from: { opacity: "0" } } },
};

describe("motion forms", () => {
  it("a cubic-bezier's x is from 0 to 1 and its y from -2 to 3 (property)", () => {
    fc.assert(
      fc.property(fc.integer({ min: -30, max: 40 }), fc.integer({ min: -30, max: 40 }), (x10, y10) => {
        const x = x10 / 10;
        const y = y10 / 10;
        const v = `cubic-bezier(${x}, ${y}, 0.5, 1)`;
        expect(ok({ ease: { a: v } })).toBe(x >= 0 && x <= 1 && y >= -2 && y <= 3);
      }),
      { seed: SEED, numRuns: 150 },
    );
  });

  it("steps takes 1 to 100 and a jump keyword; linear takes 2 to 64 stops", () => {
    expect(ok({ ease: { a: "steps(4, jump-end)" } })).toBe(true);
    expect(ok({ ease: { a: "steps(0, end)" } })).toBe(false);
    expect(ok({ ease: { a: "steps(101, end)" } })).toBe(false);
    expect(ok({ ease: { a: "steps(4, middle)" } })).toBe(false);
    expect(ok({ ease: { a: "linear(0)" } })).toBe(false);
    expect(ok({ ease: { a: `linear(${Array.from({ length: 64 }, () => "0").join(", ")})` } })).toBe(true);
    expect(ok({ ease: { a: `linear(${Array.from({ length: 65 }, () => "0").join(", ")})` } })).toBe(false);
    expect(ok({ ease: { a: "linear(0, 1 101%)" } })).toBe(false);
  });

  it("a scale is one or two numbers from 0 to 4, a shift two lengths or percents (property)", () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 60 }), (n10) => {
        const v = String(n10 / 10);
        expect(ok({ scale: { a: v } })).toBe(n10 <= 40);
        expect(ok({ scale: { a: `${v} 1` } })).toBe(n10 <= 40);
      }),
      { seed: SEED, numRuns: 60 },
    );
    expect(ok({ shift: { a: "-100% 0" } })).toBe(true);
    expect(ok({ shift: { a: "0 8px 1px" } })).toBe(false);
    expect(ok({ shift: { a: "--8px 0" } })).toBe(false);
  });

  it("a motion pair refuses at the part that is out of form", () => {
    const r = TokenSchema.parse({ motion: { a: { full: "240ms", reduced: "-1ms" } } });
    expect(r.ok ? [] : r.error.data.issues.map((i) => i.path.join("."))).toEqual(["motion.a.reduced"]);
  });

  it("view names tokens the tokens hold", () => {
    expect(ok({ ...base, view: { page: { duration: "fast", ease: "out", in: "fade" } } })).toBe(true);
    expect(ok({ ...base, view: { page: { duration: "slow", ease: "out" } } })).toBe(false);
    expect(ok({ ...base, view: { share: { duration: "fast", ease: "nope" } } })).toBe(false);
    expect(ok({ ...base, view: { page: { duration: "fast", ease: "out", out: "rise" } } })).toBe(false);
  });

  it("keyframes hold 1 to 12 frames", () => {
    const frames = (n: number) =>
      Object.fromEntries(Array.from({ length: n }, (_, i) => [`${i + 1}%`, { opacity: "0" }]));
    expect(ok({ ...base, keyframes: { k: frames(12) } })).toBe(true);
    expect(ok({ ...base, keyframes: { k: frames(13) } })).toBe(false);
    expect(ok({ ...base, keyframes: { k: {} } })).toBe(false);
  });
});

describe("motion CSS", () => {
  it("equal motion values give one class, and its rules once (property)", () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 5 }), (n) => {
        const u = { props: { animate: { name: "fade", duration: "fast", ease: "out" } } };
        const r = compileStyles(
          JSON.parse(JSON.stringify({ tokens: base, usages: Array.from({ length: n }, () => u) })),
        );
        expect(new Set(r.classes.flat()).size).toBe(1);
        expect(r.css.split("animation-name:var(--k-keyframes-fade)").length - 1).toBe(1);
      }),
      { seed: SEED, numRuns: 10 },
    );
  });

  it("enter applies with data-k-entering and staggers rows 1 to 11; exit applies with data-k-exiting", () => {
    const c = css(base, [
      { props: { enter: { name: "fade", duration: "fast", ease: "out", stagger: "step" } } },
      { props: { exit: { name: "fade", duration: "fast", ease: "out" } } },
    ]);
    expect(c).toMatch(/\[data-k-entering\]\{animation-name:var\(--k-keyframes-fade\)/);
    expect(c).toMatch(/\[data-k-exiting\]\{animation-name:var\(--k-keyframes-fade\)/);
    expect(c.match(/\[data-k-stagger="\d+"\]/g)).toHaveLength(11);
    expect(c).toContain('[data-k-stagger="11"]{animation-delay:calc(0s + 11 * var(--k-motion-step))}');
  });

  it("a motion prop naming a token the tokens lack is E1801, a layout prop in a transition E1827", () => {
    const code = (u: unknown): unknown => {
      try {
        css(base, [u]);
        return undefined;
      } catch (e) {
        return e instanceof Error ? Reflect.get(e, "code") : undefined;
      }
    };
    expect(code({ props: { animate: { name: "nope", duration: "fast", ease: "out" } } })).toBe("E1801");
    expect(code({ props: { transition: { props: ["h"], duration: "fast", ease: "out" } } })).toBe("E1827");
    expect(code({ props: { animate: { name: "fade", duration: "fast", ease: "out", iterations: 101 } } })).toBe(
      "E1801",
    );
  });

  it("paused adds one rule once an element animates", () => {
    expect(css(base)).not.toContain("k-paused");
    expect(css(base, [{ props: { animate: { name: "fade", duration: "fast", ease: "out" } } }])).toContain(
      ".k-paused{animation-play-state:paused}",
    );
  });

  it("a contrast theme's motion takes its reduced value inside its layer", () => {
    const c = css({
      ...base,
      themes: { hc: { when: "contrast", motion: { fast: { full: "200ms", reduced: "50ms" } } } },
    });
    expect(c).toContain('@media (prefers-contrast: more){\n:root[data-k-motion="reduce"]{--k-motion-fast:50ms}');
    expect(c).toContain(
      "@media (prefers-contrast: more) and (prefers-reduced-motion: reduce){\n:root{--k-motion-fast:50ms}",
    );
  });

  it("a library's keyframes keep their id", () => {
    const c = css({ opacity: { "acme.clear": "0" }, keyframes: { "acme.rise": { from: { opacity: "acme.clear" } } } });
    expect(c).toContain("@keyframes k-acme-rise{from{opacity:var(--k-opacity-acme-clear)}}");
  });
});
