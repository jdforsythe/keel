// usedFunctions (k.stored Used functions): where code counts, a module's top level or a function that is used. Seed 1337.
import fc from "fast-check";
import ts from "typescript";
import { describe, expect, test } from "vitest";
import { usedFunctions } from "../src/internal/usedFunctions.ts";
import { SEED, programOf } from "./stored-support.ts";

const HEAD = "declare const use: (n: unknown) => void\ndeclare const run: (f: () => void) => void\n";
/** The node of the call `mark()` in `source`, and whether the code holding it counts. */
const counted = (body: string): boolean => {
  const { sf, checker } = programOf(`${HEAD}declare const mark: () => void\n${body}\n`);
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

/** Each reader holds `mark()`; `true` where k.stored Used functions says the function is used. */
const CASES: readonly (readonly [string, string, boolean])[] = [
  ["a module's top level", "mark()", true],
  ["a function that is called", "const f = () => { mark() }\nf()", true],
  ["a function declaration that is called", "function f() { mark() }\nf()", true],
  ["a function nothing names again", "const f = () => { mark() }", false],
  ["a function under `typeof`", "const f = () => { mark() }\nuse(typeof f)", false],
  ["a function given to `unknown`", "const f = () => { mark() }\nuse(f)", false],
  ["a function literal under `typeof`", "use(typeof (() => { mark() }))", false],
  ["a function given where the type is a function type", "run(() => { mark() })", true],
  ["a function given by name where the type is a function type", "const f = () => { mark() }\nrun(f)", true],
  ["a function called only from its own body", "function f() { mark(); f() }", false],
  ["two functions that call only each other", "function f() { mark(); g() }\nfunction g() { f() }", false],
  ["an exported function", "export const f = () => { mark() }", true],
  ["an exported function declaration", "export function f() { mark() }", true],
  ["a function exported by a specifier", "const f = () => { mark() }\nexport { f }", true],
  ["a function bound to a name that is called", "const f = () => { mark() }\nconst g = f\ng()", true],
  ["a function bound to a name nothing uses", "const f = () => { mark() }\nconst g = f\nuse(typeof g)", false],
  ["a function that is returned from a used function", "export function make() { return () => { mark() } }", true],
  ["a function returned from a function nothing uses", "function make() { return () => { mark() } }", false],
  ["an immediately called function", "(() => { mark() })()", true],
  ["a property of an object nothing calls", "const hooks = { settled: () => { mark() } }\nuse(hooks)", false],
  ["a property called by name", "const hooks = { settled: () => { mark() } }\nhooks.settled()", true],
  ["a method of an exported object", "export const api = { run() { mark() } }", true],
  ["a method of an object given where the type has that member", "run2({ done() { mark() } })", true],
  ["a method of a class nothing makes", "class Q { drain() { mark() } }", false],
  ["a method of an exported class", "export class Q { drain() { mark() } }", true],
  ["a method called by name", "class Q { drain() { mark() } }\nnew Q().drain()", true],
  ["a function inside a used function", "export function outer() { const f = () => { mark() }\n f() }", true],
  ["a used function inside one nothing uses", "function outer() { const f = () => { mark() }\n f() }", false],
  ["a function in an object inside an exported object", "export const api = { on: { save: () => { mark() } } }", true],
  ["a function given to a timer", "setTimeout(() => { mark() }, 0)", true],
];

describe("usedFunctions: k.stored Used functions", () => {
  for (const [name, body, used] of CASES) {
    test(`${name}: code in it ${used ? "counts" : "does not count"}`, () => {
      expect(counted(`declare const run2: (o: { done: () => void }) => void\n${body}`)).toBe(used);
    });
  }

  test("with `home`, the function that holds the node, code directly in a function nothing uses counts", () => {
    const { sf, checker } = programOf("declare const mark: () => void\nfunction dead() { mark() }\n");
    const counts = usedFunctions(sf, checker);
    const dead = sf.statements.find(ts.isFunctionDeclaration);
    const call = dead?.body?.statements[0];
    if (dead === undefined || call === undefined) throw new Error("the fixture declares dead()");
    expect(counts(call)).toBe(false);
    expect(counts(call, dead)).toBe(true);
  });

  test("for any generated chain of names bound one to the next, the function is used exactly when the last name is called", () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 5 }), fc.boolean(), (links, called) => {
        const names = Array.from({ length: links + 1 }, (_, i) => `f${i}`);
        const binds = names.slice(1).map((n, i) => `const ${n} = ${names[i] ?? "f0"}`);
        const last = names[names.length - 1] ?? "f0";
        const body = ["const f0 = () => { mark() }", ...binds, called ? `${last}()` : `use(typeof ${last})`].join("\n");
        expect(counted(body), body).toBe(called);
      }),
      { seed: SEED, numRuns: 12 },
    );
  });

  test("for any generated depth of functions each called by the one outside it, the innermost counts exactly when the outermost is used", () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 5 }), fc.boolean(), (depth, exported) => {
        let body = "mark()";
        for (let i = depth - 1; i >= 0; i--)
          body = `function g${i}() { ${i === depth - 1 ? body : `${body}\n g${i + 1}()`} }`;
        const source = exported ? `export ${body}` : body;
        expect(counted(source), source).toBe(exported);
      }),
      { seed: SEED, numRuns: 10 },
    );
  });
});
