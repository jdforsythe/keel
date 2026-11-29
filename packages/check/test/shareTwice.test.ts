// E1831 at `keel check` (k.head Page transitions): two literal `share` values of one file. Seed 1337.
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { check } from "../src/index.ts";

const messages = (jsx: string) =>
  check(
    [{ path: "C.tsx", source: `import { Box } from '@keel/ui'\nexport default function C() { return ${jsx} }\n` }],
    { types: false },
  )
    .diagnostics.filter((d) => d.code === "E1831")
    .map((d) => d.message);

describe("E1831 at check", () => {
  it("is one finding at the second literal, naming both ids, and none for distinct or computed values", () => {
    expect(messages('<Box id="r"><Box id="a" share="hero">a</Box><Box id="b" share={"hero"}>b</Box></Box>')).toEqual([
      'share "hero" on two elements: a, b; give each its own value',
    ]);
    expect(messages('<Box id="r"><Box id="a" share="hero">a</Box><Box id="b" share="foot">b</Box></Box>')).toEqual([]);
    expect(messages('<Box id="r"><Box id="a" share="hero">a</Box><Box id="b" share={v}>b</Box></Box>')).toEqual([]);
  });

  it("reports a value exactly when two literals hold it (property)", () => {
    const value = fc.constantFrom("hero", "foot", "recipe.7");
    fc.assert(
      fc.property(fc.array(value, { minLength: 1, maxLength: 5 }), (vs) => {
        const kids = vs.map((v, i) => `<Box id="k${i}" share="${v}">x</Box>`).join("");
        const dupes = vs.length - new Set(vs).size;
        expect(messages(`<Box id="r">${kids}</Box>`)).toHaveLength(dupes);
      }),
      { seed: 1337, numRuns: 40 },
    );
  });
});
