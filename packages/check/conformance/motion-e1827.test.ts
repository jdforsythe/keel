// Spec: k.aria, clause "With `brandTokens` and `scale: { press: '0.97' }`, `ease: { out: 'cubic-bezier(0.2, 0, 0, 1)' }`, `<Button transition={{ props: ['bg', 'scale'], duration: 'fast', ease: 'out' }} states={{ active: { scale: 'press' } }}>` compiles to one class whose rule declares `transition` with `background-color var(--k-motion-fast) var(--k-ease-out)` and `scale var(--k-motion-fast) var(--k-ease-out)`, and a rule under `:active` declaring `scale:var(--k-scale-press)`; `props: ['w']` is a type error and, without types, one E1827 with message `transition on w lays out the page each frame; animate shift or scale`."
// Spec: k.aria, clause "With `opacity: { dim: '0.6' }`, `<Box opacity=\"dim\" states={{ hover: { opacity: '1' } }}>`, given `1: '1'`, has rules declaring `opacity:var(--k-opacity-dim)` and, under `:hover`, `opacity:var(--k-opacity-1)`; an `opacity` or `shift` token the tokens lack is E1801."
// Seed: 1337 (a property over the listed props and over props outside the list).
// The compile half (the class, its rule under `:active`, the opacity rules) is packages/ui/conformance/motion-style-props.test.ts; the type error for `props: ['w']` is motion-negative-types.test-d.ts. Here: without types, `keel check` reports E1827, and an `opacity` token the tokens lack is E1801.
import fc from "fast-check";
import { describe, expect, test } from "vitest";
import { SEED, diagnosticsOf, page, tokensWith } from "./motion-support.ts";

const tokens = tokensWith({ scale: { press: "0.97" }, ease: { out: "cubic-bezier(0.2, 0, 0, 1)" } });
const tr = (props: string): string =>
  page(`<Box transition={{ props: [${props}], duration: 'fast', ease: 'out' }}>x</Box>`);

describe("k.aria Motion: E1827 and E1801", () => {
  test("`props: ['w']` without types is one E1827 with message `transition on w lays out the page each frame; animate shift or scale`", () => {
    const d = diagnosticsOf(tr("'w'"), tokens, "E1827");
    expect(d.map((x) => x.message)).toEqual(["transition on w lays out the page each frame; animate shift or scale"]);
  });

  test("`props: ['bg', 'scale']` is no E1827", () => {
    expect(diagnosticsOf(tr("'bg', 'scale'"), tokens, "E1827")).toEqual([]);
  });

  test("a prop outside the nine is E1827 naming it, and each of the nine is none (property)", () => {
    const nine = ["opacity", "shift", "scale", "rotate", "bg", "fg", "shadow", "radius", "border"];
    fc.assert(
      fc.property(
        fc.constantFrom("w", "h", "p", "m", "gap", "fontSize", "px", "py"),
        fc.constantFrom(...nine),
        (bad, good) => {
          expect(diagnosticsOf(tr(`'${bad}'`), tokens, "E1827").map((x) => x.message)).toEqual([
            `transition on ${bad} lays out the page each frame; animate shift or scale`,
          ]);
          expect(diagnosticsOf(tr(`'${good}'`), tokens, "E1827")).toEqual([]);
        },
      ),
      { seed: SEED, numRuns: 40 },
    );
  });

  test("an `opacity` token the tokens lack is E1801, and one they hold is none", () => {
    const t = tokensWith({ opacity: { dim: "0.6", 1: "1" } });
    expect(diagnosticsOf(page('<Box opacity="nope">x</Box>'), t, "E1801")).toHaveLength(1);
    expect(diagnosticsOf(page('<Box opacity="dim">x</Box>'), t, "E1801")).toEqual([]);
  });
});
