// Spec: k.motion-rules, clause "With tokens `color: { paper: '#ffffff' }`, `overlay: { scrim: { value: '#000000cc', over: ['paper'] }, mist: { value: '#ffffff1a', over: ['paper'] } }`, `motion: { d: '200ms' }`, `ease: { out: 'ease-out' }` and keyframes `dark` (`from: { bg: 'paper' }`, `to: { bg: 'scrim' }`) and `pale` (`from: { bg: 'paper' }`, `to: { bg: 'mist' }`), `<Box animate={{ name: 'dark', duration: 'd', ease: 'out', iterations: 20 }}>` is one E1830 with message `animation \"dark\" flashes 5 times a second; at most 3: slow \"d\" to 334ms or more`, and with `name: 'pale'` none."
// k.motion-rules, Checks: "a change is a pair whose `bg` luminances differ by 0.1 or more (an overlay's is its value composited over each of its `over` colors, in each scheme, as k.values judges contrast) with the darker below 0.8"
// Seed: 1337 (no property: the clause names two keyframes).
// Built as motion-checks.test.ts judges a use: `check()` over one page with the tokens as an artifact. The tokens are the clause's alone (no `brandTokens`).
import { describe, expect, test } from "vitest";
import { diagnosticsOf, page } from "./motion-support.ts";

const tokens = JSON.parse(
  JSON.stringify({
    color: { paper: "#ffffff" },
    overlay: {
      scrim: { value: "#000000cc", over: ["paper"] },
      mist: { value: "#ffffff1a", over: ["paper"] },
    },
    motion: { d: "200ms" },
    ease: { out: "ease-out" },
    keyframes: {
      dark: { from: { bg: "paper" }, to: { bg: "scrim" } },
      pale: { from: { bg: "paper" }, to: { bg: "mist" } },
    },
  }),
);
const use = (name: string): string =>
  page(`<Box animate={{ name: '${name}', duration: 'd', ease: 'out', iterations: 20 }}>x</Box>`);

describe("k.motion-rules Checks: E1830 judges an overlay over its `over` colors", () => {
  test("`<Box animate={{ name: 'dark', duration: 'd', ease: 'out', iterations: 20 }}>` is one E1830 with message `animation \"dark\" flashes 5 times a second; at most 3: slow \"d\" to 334ms or more`", () => {
    expect(diagnosticsOf(use("dark"), tokens, "E1830").map((d) => d.message)).toEqual([
      'animation "dark" flashes 5 times a second; at most 3: slow "d" to 334ms or more',
    ]);
  });

  test("with `name: 'pale'` it is no E1830", () => {
    expect(diagnosticsOf(use("pale"), tokens, "E1830")).toEqual([]);
  });
});
