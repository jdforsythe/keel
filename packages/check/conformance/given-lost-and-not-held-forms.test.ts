// k.given Lost "So is one that still keeps a `Result` where an expression statement ends, bare or awaited (`await Promise.all(items.map((i) => saveItem(i)))`, `[rr()]`, `gen().next()`, a comma's operand, a call whose result holds one in a direct property): E1453 at the expression, the discarded message."
// k.given Not held "a parameter's carrier property past Parameters' bound: a type that names itself or grows as it expands has no last level;"
// k.given Not held "a `Result` two properties into a call's result (`{ a: { r: R } }`): as Containers, Lost reads one property in."
// k.given Not held "a carrier a getter makes (`get r() { return rr() }`): a property read is a use of what holds it, never a value made there."
// k.given Not held "a parameter a function hands only to itself, or two functions only to each other;"
// These forms are stated in the section's prose and in no Conformance bullet, so no `// Spec:` citation is written; the bullet `function loop(p: Promise<void>): void { loop(p) }` is held in stored-not-held.test.ts.
// The type pass is on. Fixtures are source text of `modules/m/a.ts` after the declarations of stored-support.ts; `R` is k.given clause 2's `Result`, a local alias.
// Reading: `mk2` is typed `() => { a: { r: R } }`; given to `unknown`, returned or stored under `unknown`, or left as a statement, its call is none, since Lost reads one property in. A parameter typed `R` inside six `Box`es (`interface Box<T> { v: T }`) holds no place.
// Reading: a generator's `next()` result is `IteratorResult<R, void>`, an object whose `value` keeps the `Result`: the Lost sentence names `gen().next()` as one such statement. A getter read only through `ok` is the Not held form: the read is a use of `g`, an object other code made.
import { testTime } from "@keel/tooling/test-time";
import { describe, test } from "vitest";
import { CHECK_CASE_BOUND } from "./check-time.ts";
import { A, DISCARDED, R, expectDiags, expectNone, file, inFn, proj, top, want } from "./stored-support.ts";

const ALIAS = `type R = ${R}\n`;

describe("k.given Lost: a statement that still keeps a `Result`", () => {
  test(
    `\`gen().next()\` as a statement, \`gen\` typed \`() => Generator<R, void, unknown>\`, is one E1453 at \`gen\`, message \`${DISCARDED}\``,
    () => {
      const head = `${ALIAS}declare const gen: () => Generator<R, void, unknown>\n`;
      expectDiags(proj(inFn("gen().next()", head)), [want("E1453", "gen().next()", DISCARDED)]);
    },
    CHECK_CASE_BOUND,
  );
});

describe("k.given Not held: what check does not judge", () => {
  test(
    "a getter's carrier: `class G { get r() { return rr() } }` with `const g = new G()` and `if (g.r.ok) use(1)` is no E1453",
    () => {
      expectNone(proj(inFn("const g = new G()\nif (g.r.ok) use(1)", `${ALIAS}class G { get r() { return rr() } }\n`)));
    },
    CHECK_CASE_BOUND,
  );

  test(
    "a parameter handed on in a self-call: `function drop(r: R, n: number): void { if (n > 0) drop(r, n - 1) }` is no E1453",
    () => {
      expectNone(proj(top("export function drop(r: R, n: number): void { if (n > 0) drop(r, n - 1) }", ALIAS)));
    },
    CHECK_CASE_BOUND,
  );
});

describe("k.given Not held: past the bounds", () => {
  test(
    "a parameter's carrier property past Parameters' bound: `export function p(t: Box<Box<Box<Box<Box<Box<R>>>>>>): void { use(t) }`, `interface Box<T> { v: T }`, is no E1453",
    () => {
      expectNone(
        proj(
          top(
            `export function p(t: ${"Box<".repeat(6)}R${">".repeat(6)}): void { use(t) }`,
            `${ALIAS}interface Box<T> { v: T }\n`,
          ),
        ),
      );
    },
    // Covers a walk six levels into one declaration's object types: it ends at the bound.
    testTime(120_000),
  );

  const MK2 = `${ALIAS}declare const mk2: () => { a: { r: R } }\n`;
  const H = file("modules/m/h.ts", "export function ignore(_p: unknown): void {}\n");
  for (const [name, body] of [
    ["given to `unknown`: `ignore(mk2())`", "ignore(mk2())"],
    ["stored under `unknown`: `let x: unknown = mk2()` with `use(x)`", "let x: unknown = mk2()\nuse(x)"],
    ["as a statement: `mk2()`", "mk2()"],
  ] as const) {
    test(
      `a \`Result\` two properties into a call's result, \`mk2\` typed \`() => { a: { r: R } }\`, ${name}, is no E1453`,
      () => {
        expectNone(proj(inFn(body, `import { ignore } from './h.ts'\n${MK2}`), A, [H]));
      },
      CHECK_CASE_BOUND,
    );
  }

  test(
    "a `Result` two properties into a call's result returned under `unknown`: `function g(): unknown { return mk2() }` is no E1453",
    () => {
      expectNone(proj(top("export function g(): unknown { return mk2() }", MK2)));
    },
    CHECK_CASE_BOUND,
  );
});
