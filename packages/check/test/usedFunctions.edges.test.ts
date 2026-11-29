// usedFunctions (k.stored Used functions) at its edges: where a function stands through parentheses, casts, `!` and
// the branches of `?:`, `&&`, `||`, `??` and a comma; the types it may be given to (`Function`, a type parameter, an
// index signature of functions, `any`); assignments, arrays, spreads, computed members, `yield`, `export default`,
// constructors and accessors. Each case holds `mark()`; `true` where the code holding it counts.
import ts from "typescript";
import { describe, expect, test } from "vitest";
import { usedFunctions } from "../src/internal/usedFunctions.ts";
import { programOf } from "./stored-support.ts";

const HEAD = [
  "declare const mark: () => void",
  "declare const use: (n: unknown) => void",
  "declare const run: (f: () => void) => void",
  "declare const take: (f: Function) => void",
  "declare const anyOf: (f: any) => void",
  "declare const numOf: (n: number) => void",
  "declare const generic: <T>(t: T) => void",
  "declare const table: (t: { [k: string]: () => void }) => void",
  "declare const named: (t: { go: () => void }) => void",
  "declare const plain: (t: { go: number }) => void",
  "declare const list: (fs: (() => void)[]) => void",
  "declare const c: boolean",
  "declare let slot: () => void",
  "declare const key: string",
  "declare const holder: { cb: () => void }",
  "declare const box: { v: number }",
  "",
].join("\n");

/** Whether the code holding the call `mark()` in `body` counts. */
const counted = (body: string): boolean => {
  const { sf, checker } = programOf(`${HEAD}${body}\n`);
  const counts = usedFunctions(sf, checker);
  let at: ts.Node | undefined;
  const find = (n: ts.Node): void => {
    if (ts.isCallExpression(n) && ts.isIdentifier(n.expression) && n.expression.text === "mark") at = n;
    ts.forEachChild(n, find);
  };
  find(sf);
  if (at === undefined) throw new Error("the fixture calls mark()");
  return counts(at);
};

const CASES: readonly (readonly [string, string, boolean])[] = [
  ["called through parentheses", "const f = () => { mark() }\n;(f)()", true],
  ["called through a cast", "const f = () => { mark() }\n;(f as () => void)()", true],
  ["called through `satisfies`", "const f = () => { mark() }\n;(f satisfies () => void)()", true],
  ["called through `!`", "const f: (() => void) | undefined = () => { mark() }\nf!()", true],
  ["a branch of `?:` that is called", "const f = () => { mark() }\n;(c ? f : f)()", true],
  ["the condition of `?:` alone", "const f = () => { mark() }\nuse((f ? 1 : 2))", false],
  ["the right of `||` that is called", "const f = () => { mark() }\n;(slot || f)()", true],
  ["the right of `??` that is called", "const f = () => { mark() }\n;(slot ?? f)()", true],
  ["the right of `&&` that is called", "const f = () => { mark() }\n;(c && f || slot)()", true],
  ["the left of `&&`, only tested", "const f = () => { mark() }\nuse(f && 1)", false],
  ["the right of a comma that is called", "const f = () => { mark() }\n;(0, f)()", true],
  ["the left of a comma", "const f = () => { mark() }\nuse((f, 1))", false],
  ["given where the type is `Function`", "take(() => { mark() })", true],
  ["given where the type is `any`", "anyOf(() => { mark() })", false],
  ["given where the type is not a function", "numOf((() => { mark() }) as unknown as number)", false],
  ["given where the type is a type parameter", "generic(() => { mark() })", true],
  ["a property of an object given where an index signature holds functions", "table({ go: () => { mark() } })", true],
  ["a property of an object given where the member is a function", "named({ go: () => { mark() } })", true],
  [
    "a property of an object given where the member is no function",
    "plain({ go: 1, other: () => { mark() } } as { go: number })",
    false,
  ],
  ["an element of an array given where the type is a function array", "list([() => { mark() }])", true],
  ["an element of an array nothing uses", "const fs = [() => { mark() }]\nuse(fs)", false],
  ["a spread element given where the type is a function array", "const fs = [() => { mark() }]\nlist([...fs])", true],
  ["assigned to a declared name nothing calls", "slot = () => { mark() }", false],
  ["assigned to a property of function type", "holder.cb = () => { mark() }", true],
  ["assigned to a property that is no function", "box.v = (() => { mark() }) as unknown as number", false],
  ["assigned to a name that is then called", "let g: () => void\ng = () => { mark() }\ng()", true],
  ["assigned to a name nothing calls", "let g: () => void\ng = () => { mark() }\nuse(typeof g)", false],
  ["a member reached by a computed name and called", "const t = { go: () => { mark() } }\nt[key]()", true],
  ["a member of an object inside an array that is exported", "export const all = [{ go: () => { mark() } }]", true],
  ["yielded from an exported generator", "export function* gen() { yield () => { mark() } }", true],
  ["the body of an arrow that is returned", "export const make = () => () => { mark() }", true],
  ["export default", "export default () => { mark() }", true],
  ["a constructor of a class that is made", "class K { constructor() { mark() } }\nnew K()", true],
  ["a constructor of a class nothing makes", "class K { constructor() { mark() } }", false],
  [
    "a constructor of a class another extends",
    "class K { constructor() { mark() } }\nexport class L extends K {}",
    true,
  ],
  ["a constructor of an exported class", "export class K { constructor() { mark() } }", true],
  ["a getter read by name", "const o = { get v() { mark(); return 1 } }\nuse(o.v)", true],
  ["a getter nothing reads", "const o = { get v() { mark(); return 1 } }\nuse(o)", false],
  [
    "a method of a class whose instance is returned from a used function",
    "class Q { m() { mark() } }\nexport function q() { return new Q() }",
    true,
  ],
  ["a method of a class exported by a specifier", "class Q { m() { mark() } }\nexport { Q }", true],
  [
    "a property whose name another member's call names",
    "const a = { go: () => { mark() } }\nconst b = { go: () => {} }\nb.go()\nuse(a)",
    false,
  ],
];

describe("usedFunctions: edges of k.stored Used functions", () => {
  for (const [name, body, used] of CASES)
    test(`${name}: code in it ${used ? "counts" : "does not count"}`, () => expect(counted(body), body).toBe(used));
});
