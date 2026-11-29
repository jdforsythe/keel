// Motion props collected as style usages (k.aria Motion): literal objects once each, others left to run time.
import { compile } from "@keel/compiler";
import { describe, expect, test } from "vitest";

const usages = (jsx: string) =>
  compile([
    {
      path: "C.tsx",
      source: `import { Box } from '@keel/ui'\nexport default function C(p: { d: string }) { return ${jsx} }\n`,
    },
  ]).artifacts["styles.json"].usages;

describe("motion usages", () => {
  test("a literal transition and animate are one usage each, a repeat none more", () => {
    const u = usages(
      `<Box id="r"><Box id="a" transition={{ props: ['bg', 'scale'], duration: 'fast', ease: 'out' }} /><Box id="b" transition={{ props: ['bg', 'scale'], duration: 'fast', ease: 'out' }} animate={{ name: 'spin', duration: 'fast', ease: 'out', iterations: 3 }} /></Box>`,
    );
    expect(u).toEqual([
      { props: { animate: { name: "spin", duration: "fast", ease: "out", iterations: 3 } } },
      { props: { transition: { props: ["bg", "scale"], duration: "fast", ease: "out" } } },
    ]);
  });

  test("a motion prop with a field that is no literal is not collected", () => {
    expect(usages(`<Box id="a" enter={{ name: 'rise', duration: p.d, ease: 'out' }} />`)).toEqual([]);
  });

  test("the transform props are style props", () => {
    expect(usages(`<Box id="a" opacity="dim" shift="down" />`)).toEqual([
      { props: { opacity: "dim" } },
      { props: { shift: "down" } },
    ]);
  });
});
