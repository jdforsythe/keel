// @vitest-environment happy-dom
// k.motion-rules Checks at render: E1828, E1829 and E1830 judge each element's `animate` and `transition`, read back from
// its classes, its own or a look's, with `keel check`'s messages; a bound `paused` is the pause control. Seed 1337.
import { signal } from "@keel/reactive";
import { s } from "@keel/schema";
import { render } from "@keel/testing";
import { type Animate, Box, Button } from "@keel/ui";
import { compileStyles } from "@keel/ui/css";
import { defineTokens } from "@keel/ui/tokens";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { motionOfClass } from "../src/internal/motionOfClass.ts";

const tokens = defineTokens({
  color: { text: "#111111", surface: "#FFFFFF" },
  motion: { fast: "120ms", d: "200ms", lift: { full: "200ms", reduced: "150ms" } },
  ease: { out: "cubic-bezier(0.2, 0, 0, 1)" },
  shift: { up: "0 -4px" },
  rotate: { full: "1turn" },
  keyframes: { spin: { to: { rotate: "full" } }, blink: { from: { bg: "text" }, to: { bg: "surface" } } },
});
const page = (view: () => Node) => Object.assign(view, { Props: s.object({}) });
const failure = (view: () => Node): { code: string; message: string } => {
  try {
    render(page(view), { props: {}, artifacts: { tokens } }).dispose();
    return { code: "", message: "" };
  } catch (e) {
    return {
      code: String(Reflect.get(e instanceof Error ? e : {}, "code")),
      message: e instanceof Error ? e.message : "",
    };
  }
};

describe("motion checks at render", () => {
  it("E1828: an endless animation with no bound paused fails, naming the element; a signal paused passes", () => {
    const spin = { name: "spin", duration: "fast", ease: "out", iterations: "infinite" } as const;
    const bare = failure(() => Box({ id: "mark", animate: spin }));
    expect(bare.code).toBe("E1828");
    expect(bare.message).toContain('<div id="mark"> animation "spin" plays without end with no paused control');
    expect(failure(() => Box({ id: "mark", animate: spin, paused: false })).code).toBe("E1828");
    expect(failure(() => Box({ id: "mark", animate: spin, paused: signal(false) })).code).toBe("");
    expect(failure(() => Box({ id: "mark", animate: { ...spin, iterations: 30 } })).code).toBe("");
    expect(failure(() => Box({ id: "mark", animate: { ...spin, iterations: 50 } })).message).toContain("plays 6 s");
  });

  it("E1829: a moving transition whose duration still runs under reduced motion fails", () => {
    const moved = failure(() => Box({ id: "lift", transition: { props: ["shift"], duration: "lift", ease: "out" } }));
    expect(moved.code).toBe("E1829");
    expect(moved.message).toContain('shift moves for 150ms under reduced motion; give "lift" reduced 0ms');
    expect(
      failure(() => Box({ id: "f", transition: { props: ["opacity"], duration: "lift", ease: "out" } })).code,
    ).toBe("");
    expect(failure(() => Box({ id: "f", transition: { props: ["shift"], duration: "fast", ease: "out" } })).code).toBe(
      "",
    );
  });

  it("E1830: a flash over 3 a second fails with the duration that passes; alternate passes", () => {
    const blink = { name: "blink", duration: "d", ease: "out", iterations: "infinite" } as const;
    const fast = failure(() => Box({ id: "sale", animate: blink, paused: signal(false) }));
    expect(fast.code).toBe("E1830");
    expect(fast.message).toContain('animation "blink" flashes 5 times a second; at most 3: slow "d" to 334ms or more');
    expect(
      failure(() => Box({ id: "sale", animate: { ...blink, direction: "alternate" }, paused: signal(false) })).code,
    ).toBe("");
  });

  it("a look's and a base set's motion are judged on the element that carries them", () => {
    const looked = defineTokens({
      ...tokens,
      look: { spinner: { animate: { name: "spin", duration: "fast", ease: "out", iterations: "infinite" } } },
      base: { button: { transition: { props: ["scale"], duration: "lift", ease: "out" } } },
    });
    const run = (view: () => Node): string => {
      try {
        render(page(view), { props: {}, artifacts: { tokens: looked } }).dispose();
        return "";
      } catch (e) {
        return e instanceof Error ? e.message : "";
      }
    };
    // A look reaches the element through the compiler's lowered classes, as compiled output passes them.
    const [lookClasses = []] = compileStyles({ tokens: looked, usages: [{ props: {}, look: "spinner" }] }).classes;
    const lowered = { id: "s", class: lookClasses.join(" ") };
    expect(run(() => Box(lowered))).toContain('animation "spin" plays without end');
    expect(run(() => Button({ id: "b", children: "Go" }))).toContain("shift moves for 150ms".replace("shift", "scale"));
  });

  it("without tokens no motion check runs", () => {
    const spin = { name: "spin", duration: "fast", ease: "out", iterations: "infinite" } as const;
    expect(() =>
      render(
        page(() => Box({ id: "m", animate: spin })),
        { props: {}, artifacts: {} },
      ).dispose(),
    ).not.toThrow();
  });

  it("motionOfClass reads back every animate value it is given (property)", () => {
    const value = fc
      .record({
        name: fc.constantFrom<"spin" | "blink">("spin", "blink"),
        duration: fc.constantFrom<"fast" | "d" | "lift">("fast", "d", "lift"),
        delay: fc.option(fc.constantFrom<"fast" | "d">("fast", "d"), { nil: undefined }),
        iterations: fc.option(fc.oneof(fc.integer({ min: 1, max: 100 }), fc.constant("infinite" as const)), {
          nil: undefined,
        }),
        direction: fc.option(fc.constantFrom<"normal" | "reverse" | "alternate">("normal", "reverse", "alternate"), {
          nil: undefined,
        }),
        fill: fc.option(
          fc.constantFrom<"none" | "forwards" | "backwards" | "both">("none", "forwards", "backwards", "both"),
          { nil: undefined },
        ),
      })
      .map(
        (r): Animate => ({
          name: r.name,
          duration: r.duration,
          ease: "out" as const,
          ...(r.delay === undefined ? {} : { delay: r.delay }),
          ...(r.iterations === undefined ? {} : { iterations: r.iterations }),
          ...(r.direction === undefined ? {} : { direction: r.direction }),
          ...(r.fill === undefined ? {} : { fill: r.fill }),
        }),
      );
    fc.assert(
      fc.property(value, (v) => {
        const el = render(
          page(() => Box({ id: "x", animate: v, paused: signal(false) })),
          {
            props: {},
            artifacts: {},
          },
        );
        const cls = [...(document.getElementById("x")?.classList ?? [])].find((c) => c.startsWith("k-animate-")) ?? "";
        el.dispose();
        expect(motionOfClass(tokens, cls)?.value).toEqual(v);
      }),
      { seed: 1337, numRuns: 60 },
    );
  });
});
