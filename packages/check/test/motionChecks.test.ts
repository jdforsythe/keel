// The motion checks (k.runtime Motion checks), beyond conformance: delays, scroll timelines, opacity flashes.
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
const codes = (jsx: string, code: string) =>
  check(
    [{ path: "C.tsx", source: `import { Box } from '@keel/ui'\nexport default function C() { return ${jsx} }\n` }],
    {
      types: false,
      artifacts: { tokens },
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
    expect(codes(use("k"), "E1830")).toEqual(['animation "k" flashes 10 times a second; at most 3']);
    expect(codes(use("soft"), "E1830")).toEqual([]);
  });

  it("a transition written as no literal is not judged", () => {
    expect(codes("<Box transition={t}>x</Box>", "E1827")).toEqual([]);
  });
});
