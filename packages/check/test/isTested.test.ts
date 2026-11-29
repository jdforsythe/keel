// isTested (k.floating 6): an expression only tested, through parentheses and the operands of `&&`, `||` and `??`, is
// the operand of `!` or `typeof`, a condition of `if`, `while`, `do`, `for` or `?:`, or an operand of a comparison; any
// other place is not one.
import ts from "typescript";
import { describe, expect, test } from "vitest";
import { isTested } from "../src/internal/isTested.ts";

/** Whether the identifier `x` in the statement `code` is only tested. */
function tested(code: string): boolean {
  const sf = ts.createSourceFile(
    "a.ts",
    `declare const x: unknown, y: unknown, c: boolean\n${code}\n`,
    ts.ScriptTarget.ES2022,
    true,
  );
  let at: ts.Node | undefined;
  const find = (n: ts.Node): void => {
    if (at === undefined && ts.isIdentifier(n) && n.text === "x" && !ts.isVariableDeclaration(n.parent)) at = n;
    ts.forEachChild(n, find);
  };
  find(sf);
  if (at === undefined) throw new Error(`no x in ${code}`);
  return isTested(at);
}

const CASES: readonly (readonly [string, boolean])[] = [
  ["!x", true],
  ["-x", false],
  ["~x", false],
  ["typeof x", true],
  ["if (x) {}", true],
  ["while (x) {}", true],
  ["do {} while (x)", true],
  ["for (; x; ) {}", true],
  ["for (x; c; ) {}", false],
  ["x ? 1 : 2", true],
  ["c ? x : 2", false],
  ["x === 1", true],
  ["1 !== x", true],
  ["x < 1", true],
  ["x + 1", false],
  ["x", false],
  ["(x)", false],
  ["!(x)", true],
  ["!(x && y)", true],
  ["!(y || x)", true],
  ["if (x ?? y) {}", true],
  ["!(x + 1)", false],
  ["!(x, y)", false],
  ["x && y", false],
  ["const z = x || y", false],
  ["use(x)", false],
];

describe("isTested", () => {
  for (const [code, want] of CASES)
    test(`\`${code}\`: ${want ? "tested" : "not only tested"}`, () => expect(tested(code)).toBe(want));
});
