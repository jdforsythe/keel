// Spec: k.motion-rules, clause "`matchMedia('(min-width: 40em)')` in a component file is one E1601 with message `matchMedia outside ctx; use CSS: a style prop keyed by a breakpoint`."
// k.motion-rules, Rules: "`matchMedia` of a reduced-motion query names `appearance(ctx).reduced()`, and of any other query has message `matchMedia outside ctx; use CSS: a style prop keyed by a breakpoint`."
// Seed: 1337 (no property: the clause names one query).
// Built as motion-ambient-e1601.test.ts judges a component file: `check()` over one file, without types.
import { check } from "@keel/check";
import { describe, expect, test } from "vitest";

const e1601 = (source: string) =>
  check([{ path: "C.tsx", source }], { types: false }).diagnostics.filter((d) => d.code === "E1601");
const COMPONENT = (body: string): string =>
  `import { Box } from '@keel/ui'\nexport default function C() { ${body}; return <Box id="c">x</Box> }\n`;

describe("k.motion-rules Rules: E1601 for a breakpoint query", () => {
  test("`matchMedia('(min-width: 40em)')` in a component file is one E1601 with message `matchMedia outside ctx; use CSS: a style prop keyed by a breakpoint`", () => {
    expect(e1601(COMPONENT("matchMedia('(min-width: 40em)')")).map((d) => d.message)).toEqual([
      "matchMedia outside ctx; use CSS: a style prop keyed by a breakpoint",
    ]);
  });
});
