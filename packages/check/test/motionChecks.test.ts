// The motion checks (k.motion-rules Checks), beyond conformance: delays, scroll timelines, opacity flashes.
import { describe, expect, it } from "vitest";
import { check } from "../src/index.ts";

const tokens = {
  motion: { fast: "100ms", wait: "4s", d: "100ms", lift: { full: "200ms", reduced: "50ms" } },
  ease: { out: "ease-out" },
  opacity: { 0: "0", 1: "1", half: "0.6" },
  scale: { big: "2" },
  keyframes: {
    k: { from: { opacity: "0" }, to: { opacity: "1" } },
    soft: { from: { opacity: "half" }, to: { opacity: "1" } },
  },
};
const codes = (jsx: string, code: string, artifacts: Readonly<Record<string, unknown>> = tokens) =>
  check(
    [{ path: "C.tsx", source: `import { Box } from '@keel/ui'\nexport default function C() { return ${jsx} }\n` }],
    {
      types: false,
      artifacts: { tokens: artifacts },
    },
  )
    .diagnostics.filter((d) => d.code === code)
    .map((d) => d.message);

describe("motion checks", () => {
  it("E1828 counts the delay, and a scroll timeline is never one", () => {
    expect(
      codes(
        "<Box animate={{ name: 'k', duration: 'fast', ease: 'out', delay: 'wait', iterations: 11 }}>x</Box>",
        "E1828",
      ),
    ).toEqual(['animation "k" plays 5.1 s with no paused control']);
    expect(
      codes(
        "<Box animate={{ name: 'k', duration: 'fast', ease: 'out', delay: 'wait', iterations: 10 }}>x</Box>",
        "E1828",
      ),
    ).toEqual([]);
    expect(codes("<Box animate={{ name: 'k', ease: 'out', timeline: 'view' }}>x</Box>", "E1828")).toEqual([]);
  });

  it("E1829 names the first moving prop once per transition", () => {
    expect(
      codes(
        "<Box transition={{ props: ['opacity', 'scale', 'shift'], duration: 'lift', ease: 'out' }}>x</Box>",
        "E1829",
      ),
    ).toEqual(['scale moves for 50ms under reduced motion; give "lift" reduced 0ms']);
  });

  it("E1830 judges an opacity change of 0.5 or more, not a smaller one", () => {
    const use = (name: string) =>
      `<Box animate={{ name: '${name}', duration: 'd', ease: 'out', iterations: 20 }}>x</Box>`;
    expect(codes(use("k"), "E1830")).toEqual([
      'animation "k" flashes 10 times a second; at most 3: slow "d" to 334ms or more',
    ]);
    expect(codes(use("soft"), "E1830")).toEqual([]);
  });

  it("E1830 judges a frame's bg that names an overlay, composited over each of its over colors", () => {
    const shaded = {
      ...tokens,
      color: { ink: "#111111", paper: "#ffffff" },
      overlay: { scrim: { value: "#000000cc", over: ["paper"] }, mist: { value: "#ffffff1a", over: ["paper"] } },
      keyframes: {
        dark: { from: { bg: "paper" }, to: { bg: "scrim" } },
        pale: { from: { bg: "paper" }, to: { bg: "mist" } },
      },
    };
    const use = (name: string) =>
      `<Box animate={{ name: '${name}', duration: 'd', ease: 'out', iterations: 20 }}>x</Box>`;
    expect(codes(use("dark"), "E1830", shaded)).toEqual([
      'animation "dark" flashes 10 times a second; at most 3: slow "d" to 334ms or more',
    ]);
    expect(codes(use("pale"), "E1830", shaded)).toEqual([]);
  });

  it("E1828 and E1829 judge each theme, and E1830 the reduced form at reduced values", () => {
    const themed = {
      ...tokens,
      motion: { ...tokens.motion, calm: { full: "100ms", reduced: "0ms" } },
      themes: { slow: { motion: { fast: "1s", calm: { full: "400ms", reduced: "100ms" } } } },
    };
    expect(
      codes("<Box animate={{ name: 'k', duration: 'fast', ease: 'out', iterations: 6 }}>x</Box>", "E1828", themed),
    ).toEqual(['animation "k" plays 6 s with no paused control']);
    expect(
      codes("<Box transition={{ props: ['shift'], duration: 'calm', ease: 'out' }}>x</Box>", "E1829", themed),
    ).toEqual(['shift moves for 100ms under reduced motion; give "calm" reduced 0ms']);
    const reducedFlash = {
      ...tokens,
      motion: { ...tokens.motion, p: { full: "2s", reduced: "100ms" } },
      keyframes: { ...tokens.keyframes, calm: { from: { opacity: "1" }, reduced: "k" } },
    };
    expect(
      codes(
        "<Box animate={{ name: 'calm', duration: 'p', ease: 'out', iterations: 20 }}>x</Box>",
        "E1830",
        reducedFlash,
      ),
    ).toEqual(['animation "calm" flashes 10 times a second; at most 3: slow "p" to 334ms or more']);
  });

  it("E1601 names appearance(ctx).reduced() for a reduced-motion query only", () => {
    const e1601 = (call: string) =>
      check([{ path: "C.tsx", source: `export default function C() { ${call}; return null }\n` }], { types: false })
        .diagnostics.filter((d) => d.code === "E1601")
        .map((d) => d.message);
    expect(e1601("matchMedia('(prefers-reduced-motion: reduce)')")[0]).toContain("appearance(ctx).reduced()");
    const other = e1601("matchMedia('(min-width: 40em)')");
    expect(other).toHaveLength(1);
    expect(other).toEqual(["matchMedia outside ctx; use CSS: a style prop keyed by a breakpoint"]);
    expect(e1601("matchMedia(q)")).toEqual(other);
  });

  it("a transition written as no literal is not judged", () => {
    expect(codes("<Box transition={t}>x</Box>", "E1827")).toEqual([]);
  });

  it("a literal look's animate and transition are judged at each use, unless the element writes its own", () => {
    const looked = {
      ...tokens,
      look: {
        spinner: { animate: { name: "k", duration: "fast", ease: "out", iterations: "infinite" } },
        lifted: { transition: { props: ["scale"], duration: "lift", ease: "out" } },
      },
    };
    expect(codes("<Box look='spinner'>x</Box>", "E1828", looked)).toEqual([
      'animation "k" plays without end with no paused control',
    ]);
    expect(codes("<Box look='spinner' paused={stopped}>x</Box>", "E1828", looked)).toEqual([]);
    expect(
      codes("<Box look='spinner' animate={{ name: 'k', duration: 'fast', ease: 'out' }}>x</Box>", "E1828", looked),
    ).toEqual([]);
    expect(codes("<Box look='lifted'>x</Box>", "E1829", looked)).toEqual([
      'scale moves for 50ms under reduced motion; give "lift" reduced 0ms',
    ]);
    expect(codes("<Box look='nope'>x</Box>", "E1829", looked)).toEqual([]);
  });
});
