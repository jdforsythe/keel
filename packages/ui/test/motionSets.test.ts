// k.aria Motion and k.motion Animations in sets: a `base` set's `transition` and `animate` sit on its role's selector
// in `keel.base`; a look's motion props give the element their classes unless it writes its own; a `base` set takes
// no `enter` or `exit`. Seed 1337.
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { compileStyles } from "../src/css/index.ts";
import { TokenSchema } from "../src/tokens/index.ts";
import { defineTokens } from "../src/tokens/index.ts";

const motion = {
  color: { accent: "#0A4D8C" },
  motion: { quick: "160ms", base: "240ms" },
  ease: { out: "cubic-bezier(0.2, 0, 0, 1)" },
  opacity: { clear: "0" },
  scale: { press: "0.97" },
  rotate: { turn: "1turn" },
  keyframes: { fade: { from: { opacity: "clear" } }, spin: { to: { rotate: "turn" } } },
} as const;
const layer = (css: string): string => css.slice(css.indexOf("@layer keel.base{"));

describe("motion in base and look sets", () => {
  it("a base set's transition and animate are declared on the role's selector inside keel.base", () => {
    const tokens = defineTokens({
      ...motion,
      base: {
        button: {
          transition: { props: ["bg", "scale"], duration: "quick", ease: "out" },
          states: { active: { scale: "press" } },
        },
        heading: { animate: { name: "fade", duration: "base", ease: "out" } },
      },
    });
    const { css } = compileStyles({ tokens, usages: [] });
    const base = layer(css);
    expect(base).toContain(
      ".k-button{transition:background-color var(--k-motion-quick) var(--k-ease-out),scale var(--k-motion-quick) var(--k-ease-out)}",
    );
    expect(base).toContain(".k-heading{animation-name:var(--k-keyframes-fade);");
    expect(css).toContain(".k-paused{animation-play-state:paused}");
  });

  it("a look's motion props are the element's classes unless it writes its own", () => {
    const tokens = defineTokens({
      ...motion,
      look: {
        toast: {
          bg: "accent",
          enter: { name: "fade", duration: "quick", ease: "out" },
          exit: { name: "fade", duration: "quick", ease: "out" },
          transition: { props: ["opacity"], duration: "quick", ease: "out" },
        },
      },
    });
    const own = { name: "spin", duration: "base", ease: "out" } as const;
    const { classes, css } = compileStyles({
      tokens,
      usages: [{ props: {}, look: "toast" }, { props: { enter: own }, look: "toast" }, { props: { enter: own } }],
    });
    const [fromLook = [], mixed = [], plain = []] = classes;
    expect(fromLook.some((c) => c.startsWith("k-enter-"))).toBe(true);
    expect(fromLook.some((c) => c.startsWith("k-exit-"))).toBe(true);
    expect(fromLook.some((c) => c.startsWith("k-transition-"))).toBe(true);
    const ownEnter = plain.find((c) => c.startsWith("k-enter-"));
    expect(mixed.filter((c) => c.startsWith("k-enter-"))).toEqual([ownEnter]);
    expect(css).toContain("dialog[data-k-exiting]");
  });

  it("an exiting dialog takes the open modal's placement first in keel.base, below every app rule", () => {
    const tokens = defineTokens(motion);
    const { css } = compileStyles({
      tokens,
      usages: [{ props: { exit: { name: "fade", duration: "base", ease: "out" } } }],
    });
    const base = layer(css);
    expect(
      base.startsWith(
        "@layer keel.base{\n:where(dialog[data-k-exiting]){display:block;position:fixed;inset-block:0;max-width:calc(100% - 6px - 2em);max-height:calc(100% - 6px - 2em);overflow:auto;z-index:2147483647}\n",
      ),
    ).toBe(true);
    expect(css.slice(0, css.indexOf("@layer keel.base{"))).not.toContain("data-k-exiting");
    expect(compileStyles({ tokens, usages: [{ props: {} }] }).css).not.toContain("data-k-exiting");
  });

  it("a look's motion naming a missing token is E1801 though no element uses it", () => {
    const tokens = defineTokens({
      ...motion,
      look: { bad: { animate: { name: "nope", duration: "base", ease: "out" } } },
    });
    let code = "";
    try {
      compileStyles({ tokens, usages: [] });
    } catch (e) {
      code = String(Reflect.get(e instanceof Error ? e : {}, "code"));
    }
    expect(code).toBe("E1801");
  });

  it("a base set with enter or exit, or a set's transition on a layout prop, fails TokenSchema", () => {
    for (const kind of ["enter", "exit"])
      expect(
        TokenSchema.parse({ ...motion, base: { button: { [kind]: { name: "fade", duration: "quick", ease: "out" } } } })
          .ok,
      ).toBe(false);
    expect(
      TokenSchema.parse({ ...motion, look: { a: { transition: { props: ["w"], duration: "quick", ease: "out" } } } })
        .ok,
    ).toBe(false);
    expect(
      TokenSchema.parse({ ...motion, look: { a: { enter: { name: "fade", duration: "quick", ease: "out" } } } }).ok,
    ).toBe(true);
  });

  it("any base transition compiles to exactly one rule on its role (property)", () => {
    const props = ["opacity", "shift", "scale", "rotate", "bg", "fg", "shadow", "radius", "border"] as const;
    fc.assert(
      fc.property(fc.subarray([...props], { minLength: 1 }), (list) => {
        const tokens = defineTokens({
          ...motion,
          base: { link: { transition: { props: list, duration: "quick", ease: "out" } } },
        });
        const base = layer(compileStyles({ tokens, usages: [] }).css);
        expect(base.split(".k-link{transition:").length).toBe(2);
      }),
      { seed: 1337, numRuns: 40 },
    );
  });
});
