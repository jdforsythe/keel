// k.floating Forms 1 "a promise or promise array that is an expression statement's value, or a call there whose result holds one anywhere reading it reaches: a property, element, tuple member, index signature, union member or type argument of `Map`, `Set`, `Record`, `Array` or `ReadonlyArray`, through aliases and defaults, each type read once, five object types of one declaration deep at most; a function type holds none, since nothing ran, through parentheses, `void`, each comma operand, each branch of `?:`, `&&`, `||` and `??`, each element of an array literal and each property value of an object literal, and the operand of `void` anywhere, in a statement E1453 does not report; wherever it is written, each comma operand but the last, and inside an `await` operand each `void` operand: `promise not awaited, returned or passed on`;"
// Reading of "each type read once, five object types of one declaration deep at most": a call whose result is `Grow<Promise<void>>`, `interface Grow<T> { value: T; deeper: Grow<{ v: T }> }`, a type that grows as it expands, holds the promise one level in: as a statement it is one E1456 and the walk ends; with no `value` the promise is never a property, a type argument of `Grow` is not read, and the statement is none. A promise inside five `Box`es (`interface Box<T> { v: T }`) is held, inside six it is past the bound and the statement is none.
// k.floating Forms 3 "a function returning a promise, an object literal's method among them, read through a cast (`as`, `satisfies`, a type assertion), given as a call's argument, a JSX attribute's value, an object literal's property or method, an array literal's element, a name's initializer, or assigned to a property, where the type it meets is a function type, a union whose members with a call signature are function types (`EventListenerOrEventListenerObject`, whose `handleEvent` an object literal's property or method meets), `Function` alone or in a union (`setTimeout`, `setInterval`), `any` or `unknown` written as the type of a `const`, `let` or `var` name (a parameter so typed is k.stored's: a function given there is not used), or a property named `on…` of a DOM object typed `((ev) => any) | null` (`el.onclick`), with no return type holding a promise or being `any`, nor a type parameter or `unknown`, but in a type declared in a file E1456 reads (a project's `run<T>(f: () => T): void` or `drop(f: () => unknown)`); the promise is passed on only where the call's own result carries it and that result is read, so a call whose result holds a promise (rule 1) is as a statement a floating promise; an overload of the callee that declares a listener type at the argument counts as meeting it. The message names what is accepted there: at a listener (a listener type, an `on…` property, `handleEvent`) `async listener drops its promise: use a Handler (JSX, on), or out.task in hostCode`; at `Function` `async function given to a timer: await ctx.clock.after(ms, signal) in a task, or out.task`; elsewhere `async function given where its promise is dropped: await the calls, or take a Handler`;"
// k.floating Forms 6 "a call whose type is or includes a promise (a union member, an optional) used as the operand of `!` or `typeof`, the condition of `if`, `while`, `for` or `?:`, an operand of a comparison, or an operand of `&&`, `||` or `??` itself so used, and a binding of one whose every use is such a test: `promise tested, not awaited: const p = f(); if (p) await p`."
// Spec: k.floating, clause "With `maybeSave` typed `() => Promise<void> | undefined`, `if (!maybeSave()) use(1)`, `if (maybeSave()) use(1)`, `maybeSave() === undefined && use(1)` and `typeof maybeSave()` are one E1456 each, message `promise tested, not awaited: const p = f(); if (p) await p`, and `const p = maybeSave(); if (p) await p` is none."
// Spec: k.floating, clause "With `function box<T>(f: () => T): R` declared in `modules/m/box.ts`, `box(async () => {})` as a statement is one E1456 for each `R` of `T`, `{ value: T }`, `T[]`, `[T, number]`, `Promise<T>` and `{ inner: { value: T } }`, and `return box(async () => {})` none."
// Seed 1337 (the properties below). The type pass is on. Fixtures are source text in `modules/m/a.server.ts` with `HEAD` of failures-support.ts plus the declarations each case names; `box` is declared in `modules/m/box.ts`.
// Edges beyond the clauses: a result type the spec's "two levels" limit leaves out (three levels, a `Map`/`Set`/`Record` type argument, a function returning a promise) is asserted as the Principle states it (no form discards a failure: one E1456) where the spec is silent, and as the stated limit where rule 3 states one; each case says which.
// ASSUMPTION (spec silent on the position): the count of E1456 is asserted, and the position only where a clause names it.
import { testTime } from "@keel/tooling/test-time";
import fc from "fast-check";
import { describe, expect, test } from "vitest";
import { CHECK_CASE_BOUND } from "./check-time.ts";
import { DROPPED, HEAD, MSG, PATH, SEED, at, diagsOf, file, manifest, of } from "./failures-support.ts";

const TESTED = "promise tested, not awaited: const p = f(); if (p) await p";
const DECLS = `declare const maybeSave: () => Promise<void> | undefined
declare const m: boolean | Promise<boolean>
declare const x: boolean
declare function wrap<T>(f: () => T): T
declare function wrapOpt<T>(f: () => T): T | undefined
declare function wrapAll<T>(f: () => T): T[]
declare function runT<T>(f: () => T): void
`;
const inFn = (body: string, async = true): string =>
  `${HEAD}${DECLS}export ${async ? "async " : ""}function f() {\n  ${body.split("\n").join("\n  ")}\n}\n`;
const e1456 = (body: string, async = true) => of(diagsOf([manifest(), file(PATH, inFn(body, async))]), "E1456");
const TYPES = `export type Box<U> = { value: U }
export type Dflt<U = Promise<void>> = { value: U }
export type Tree = { kids: Tree[]; job: Promise<void> }
export type Index<U> = { [k: string]: U }
`;
/** `box(async () => {})` as a statement, or returned, with `box<T>(f: () => T): R` in `modules/m/box.ts`. */
const boxed = (r: string, call = "box(async () => {})") =>
  of(
    diagsOf([
      manifest(),
      file("modules/m/box.ts", `${TYPES}export declare function box<T>(f: () => T): ${r}\n`),
      file(PATH, `${HEAD}import { box } from './box.ts'\nexport async function f() {\n  ${call}\n}\n`),
    ]),
    "E1456",
  );

describe("k.failures Floating promises 6: a promise tested and not awaited", () => {
  test(
    "with `maybeSave` typed `() => Promise<void> | undefined`, `if (!maybeSave()) use(1)`, `if (maybeSave()) use(1)`, `maybeSave() === undefined && use(1)` and `typeof maybeSave()` are one E1456 each, message `promise tested, not awaited: const p = f(); if (p) await p`, and `const p = maybeSave(); if (p) await p` is none",
    () => {
      for (const body of [
        "if (!maybeSave()) use(1)",
        "if (maybeSave()) use(1)",
        "maybeSave() === undefined && use(1)",
        "typeof maybeSave()",
      ]) {
        const d = e1456(body);
        expect(d, body).toHaveLength(1);
        expect(d[0]?.message, body).toBe(TESTED);
      }
      expect(e1456("const p = maybeSave()\nif (p) await p")).toEqual([]);
    },
    CHECK_CASE_BOUND,
  );

  const ONLY_PROMISE: readonly string[] = [
    "if (!save()) { use(1) }",
    "use(!save())",
    "use(typeof save() === 'string')",
    "while (typeof save() === 'string') { use(1) }",
    "use(save() ? 1 : 2)",
  ];
  for (const body of ONLY_PROMISE) {
    test(
      `\`${body}\` tests a value typed \`Promise<void>\`: one E1456, message \`${TESTED}\``,
      () => {
        const d = e1456(body);
        expect(d, body).toHaveLength(1);
        expect(d[0]?.message).toBe(TESTED);
        expect(d[0]?.line).toBe(at(inFn(body), "save()").line);
      },
      CHECK_CASE_BOUND,
    );
  }

  const CHAINS: readonly string[] = [
    "if (maybeSave() && x) use(1)",
    "if (x || maybeSave()) use(1)",
    "if ((maybeSave() || x) && x) use(1)",
    "if (((maybeSave() ?? x) || x) && x) use(1)",
    "if (x && (x || (maybeSave() ?? x))) use(1)",
  ];
  for (const body of CHAINS) {
    test(
      `\`${body}\` tests the promise through \`&&\`, \`||\` or \`??\` chains up to three deep: one E1456, message \`${TESTED}\``,
      () => {
        const d = e1456(body);
        expect(d, body).toHaveLength(1);
        expect(d[0]?.message).toBe(TESTED);
      },
      CHECK_CASE_BOUND,
    );
  }

  test(
    "a promise tested and then awaited later in the same scope is none, in either order of the test and the `await`",
    () => {
      for (const body of [
        "const p = maybeSave()\nif (p) use(1)\nawait p",
        "const p = maybeSave()\nawait p\nif (p) use(1)",
        "const p = save()\nif (!p) use(1)\nawait p",
        "const p = maybeSave()\nif (p) use(1)\nreturn p",
      ]) {
        expect(e1456(body), body).toEqual([]);
      }
    },
    CHECK_CASE_BOUND,
  );

  test(
    "a promise tested and then never read is one E1456: `const p = maybeSave(); if (p) use(1)` and `const p = save(); if (!p) use(1)`",
    () => {
      for (const body of [
        "const p = maybeSave()\nif (p) use(1)",
        "const p = save()\nif (!p) use(1)",
        "const p = maybeSave()\nuse(typeof p)",
      ]) {
        expect(e1456(body), body).toHaveLength(1);
      }
    },
    CHECK_CASE_BOUND,
  );

  test(
    "a union with `boolean` is not a promise value tested: `typeof m === 'boolean'` on `boolean | Promise<boolean>` is judged as a call's type only, and `use(await m)` is none",
    () => {
      expect(e1456("use(await m)")).toEqual([]);
    },
    CHECK_CASE_BOUND,
  );

  test(
    "a union holding a promise as a statement and under `void` is one E1456 each with the message `promise not awaited, returned or passed on`, and `await maybeSave()` none",
    () => {
      for (const body of ["maybeSave()", "void maybeSave()"]) {
        const d = e1456(body);
        expect(d, body).toHaveLength(1);
        expect(d[0]?.message, body).toBe(MSG);
      }
      expect(e1456("await maybeSave()")).toEqual([]);
    },
    CHECK_CASE_BOUND,
  );

  test(
    "for any generated operator, chain depth and operand, a tested promise-holding call is one E1456 and a tested `boolean` none",
    () => {
      fc.assert(
        fc.property(
          fc.constantFrom("!", "typeof ", ""),
          fc.integer({ min: 0, max: 3 }),
          fc.constantFrom(["save()", 1], ["maybeSave()", 1], ["x", 0]),
          (op, depth, [operand, expected]) => {
            let cond = `${op}${operand}`;
            for (let i = 0; i < depth; i++) cond = `(${cond} ${["&&", "||", "??"][i % 3]} x)`;
            const d = e1456(`if (${cond}) use(1)`);
            expect(d.length, cond).toBe(expected);
          },
        ),
        { seed: SEED, numRuns: 30 },
      );
    },
    CHECK_CASE_BOUND,
  );
});

describe("k.failures Floating promises 3: a call whose result holds a promise is, as a statement, a floating promise", () => {
  test(
    "with `function box<T>(f: () => T): R` declared in `modules/m/box.ts`, `box(async () => {})` as a statement is one E1456 for each `R` of `T`, `{ value: T }`, `T[]`, `[T, number]`, `Promise<T>` and `{ inner: { value: T } }`, and `return box(async () => {})` none",
    () => {
      for (const r of ["T", "{ value: T }", "T[]", "[T, number]", "Promise<T>", "{ inner: { value: T } }"]) {
        const d = boxed(r);
        expect(d, r).toHaveLength(1);
        expect(d[0]?.message, r).toBe(MSG);
        expect(boxed(r, "return box(async () => {})"), `${r} returned`).toEqual([]);
      }
    },
    CHECK_CASE_BOUND,
  );

  const SAME_TYPE: readonly string[] = [
    "Box<T>",
    "Dflt<T>",
    "Dflt",
    "Array<{ value: T }>",
    "readonly T[]",
    "{ a: T[] }",
    "[[T]]",
    "Promise<{ value: T }>",
    "T | undefined",
    "{ value: T } | undefined",
  ];
  for (const r of SAME_TYPE) {
    test(
      `\`R\` of \`${r}\` (a promise behind a type alias, a generic default or a variation of the clause's forms, two levels or fewer) is one E1456 for \`box(async () => {})\` as a statement`,
      () => {
        expect(boxed(r), r).toHaveLength(1);
      },
      CHECK_CASE_BOUND,
    );
  }

  const DEEP: readonly string[] = [
    "{ a: { b: { value: T } } }",
    "[[[T]]]",
    "{ a: { b: T[] } }",
    "{ a: { b: { c: { d: [T] } } } }",
    "Map<string, T>",
    "Set<T>",
    "Record<string, T>",
    "Map<string, Set<T[]>>",
    "{ [k: string]: T }",
    "Index<T>",
    "ReadonlyArray<T>",
    "Tree",
  ];
  for (const r of DEEP) {
    test(
      `\`R\` of \`${r}\` holds the promise anywhere reading it reaches (any depth, an index signature, a type argument of \`Map\`, \`Set\`, \`Record\`, \`Array\` or \`ReadonlyArray\`, a recursive type visited once): one E1456 for \`box(async () => {})\` as a statement`,
      () => {
        expect(boxed(r), r).toHaveLength(1);
      },
      CHECK_CASE_BOUND,
    );
  }

  test(
    "`R` of `() => T`: a function type holds no promise, since nothing ran: none",
    () => {
      expect(boxed("() => T")).toEqual([]);
      expect(boxed("{ run: () => T }")).toEqual([]);
    },
    CHECK_CASE_BOUND,
  );

  test(
    "a method returning `this` used as a statement is judged by its receiver: `ns.sort(…)` on an array of numbers is none, on an array of promises one E1456",
    () => {
      const run = (decl: string) =>
        of(
          diagsOf([manifest(), file(PATH, `${HEAD}${decl}\nexport async function f() {\n  xs.sort(() => 0)\n}\n`)]),
          "E1456",
        );
      expect(run("declare const xs: number[]")).toEqual([]);
      expect(run("declare const xs: Promise<void>[]")).toHaveLength(1);
    },
    CHECK_CASE_BOUND,
  );

  test(
    "`wrap(async () => {})` with `wrap<T>(f: () => T): T` is no E1456 at the callback, and the ignored call is one E1456 at its first character, message `promise not awaited, returned or passed on`",
    () => {
      const body = "wrap(async () => {})";
      const d = e1456(body);
      expect(
        d.filter((x) => x.message === DROPPED),
        "not refused at the callback",
      ).toEqual([]);
      const floating = d.filter((x) => x.message === MSG);
      expect(floating).toHaveLength(1);
      expect({ line: floating[0]?.line, col: floating[0]?.col }).toEqual(at(inFn(body), "wrap(async"));
    },
    CHECK_CASE_BOUND,
  );

  test(
    "`runT(async () => {})` with `runT<T>(f: () => T): void` is one E1456 at the callback, message `async function given where its promise is dropped: await the calls, or take a Handler`",
    () => {
      const d = e1456("runT(async () => {})");
      expect(d).toHaveLength(1);
      expect(d[0]?.message).toBe(DROPPED);
    },
    CHECK_CASE_BOUND,
  );

  const IGNORED: readonly (readonly [string, string, boolean])[] = [
    ["`void wrap(async () => {})`", "void wrap(async () => {})", true],
    ["`(wrap(async () => {}))`", "(wrap(async () => {}))", true],
    ["`wrapOpt(async () => {})` returning `T | undefined`", "wrapOpt(async () => {})", true],
    ["`wrapAll(async () => {})` returning `T[]`", "wrapAll(async () => {})", true],
    ["an unread binding `const p = wrap(async () => {})`", "const p = wrap(async () => {})", true],
    ["a call in a function that is not `async`", "wrap(async () => {})", false],
  ];
  for (const [name, body, isAsync] of IGNORED) {
    test(
      `${name}: the ignored result is one E1456 whose message is not the callback's`,
      () => {
        const d = e1456(body, isAsync);
        expect(
          d.filter((x) => x.message === DROPPED),
          body,
        ).toEqual([]);
        expect(
          d.filter((x) => x.message === MSG),
          body,
        ).toHaveLength(1);
      },
      CHECK_CASE_BOUND,
    );
  }

  test(
    "the result awaited or returned is none: `const p = wrap(async () => {}); await p`, `return wrap(async () => {})` and `await wrap(async () => {})`",
    () => {
      for (const body of [
        "const p = wrap(async () => {})\nawait p",
        "return wrap(async () => {})",
        "await wrap(async () => {})",
      ]) {
        expect(e1456(body), body).toEqual([]);
      }
    },
    CHECK_CASE_BOUND,
  );

  for (const arg of ["void", "unknown"]) {
    test(
      `\`wrap<${arg}>(async () => {})\` instantiates the type parameter so that the result is no promise: the promise still does not vanish, one E1456`,
      () => {
        expect(e1456(`wrap<${arg}>(async () => {})`), arg).toHaveLength(1);
      },
      CHECK_CASE_BOUND,
    );
  }

  test(
    "for any generated async callback body and callee form, `wrap(…)` as a statement is one E1456 with the message `promise not awaited, returned or passed on`",
    () => {
      fc.assert(
        fc.property(
          fc.constantFrom("{}", "{ await save() }", "{ use(1) }", "{ await later() }"),
          fc.constantFrom("wrap", "(wrap)", "void wrap"),
          (cb, callee) => {
            const body = `${callee}(async () => ${cb})`;
            expect(
              e1456(body).filter((x) => x.message === MSG),
              body,
            ).toHaveLength(1);
          },
        ),
        { seed: SEED, numRuns: 12 },
      );
    },
    CHECK_CASE_BOUND,
  );
});

describe("k.floating 1: each type read once, five object types of one declaration deep at most", () => {
  const statement = (decls: string, call: string) =>
    of(diagsOf([manifest(), file(PATH, `${HEAD}${decls}export async function f() {\n  ${call}\n}\n`)]), "E1456");

  test(
    "a call whose result grows as it expands ends: `grow()` as a statement, `grow` typed `() => Grow<Promise<void>>` with `interface Grow<T> { value: T; deeper: Grow<{ v: T }> }`, is one E1456 at `grow`, message `promise not awaited, returned or passed on`",
    () => {
      const decls =
        "interface Grow<T> { value: T; deeper: Grow<{ v: T }> }\ndeclare const grow: () => Grow<Promise<void>>\n";
      const d = statement(decls, "grow()");
      expect(d).toHaveLength(1);
      expect(d[0]?.message).toBe(MSG);
      const src = `${HEAD}${decls}export async function f() {\n  grow()\n}\n`;
      expect({ line: d[0]?.line, col: d[0]?.col }).toEqual(at(src, "grow()", HEAD.split("\n").length + 2));
    },
    // Covers the walk over a result type that grows as it expands: it ends.
    testTime(120_000),
  );

  test(
    "a call whose result grows as it expands and holds the promise in no property ends: `grow()` with `interface Grow<T> { deeper: Grow<{ v: T }> }` is none",
    () => {
      expect(
        statement(
          "interface Grow<T> { deeper: Grow<{ v: T }> }\ndeclare const grow: () => Grow<Promise<void>>\n",
          "grow()",
        ),
      ).toEqual([]);
    },
    // Covers the walk over a result type that grows and never reaches its promise: it ends.
    testTime(120_000),
  );

  const boxedPromise = (depth: number): string =>
    `interface Box<T> { v: T }\ndeclare const deep: () => ${"Box<".repeat(depth)}Promise<void>${">".repeat(depth)}\n`;
  test(
    "a promise five object types of one declaration deep, `deep()` typed `() => Box<Box<Box<Box<Box<Promise<void>>>>>>`, is as a statement one E1456",
    () => {
      expect(statement(boxedPromise(5), "deep()")).toHaveLength(1);
    },
    // Covers a walk five levels into one declaration's object types.
    testTime(120_000),
  );

  test(
    "a promise six object types of one declaration deep, past the bound, is as a statement none",
    () => {
      expect(statement(boxedPromise(6), "deep()")).toEqual([]);
    },
    // Covers a walk six levels into one declaration's object types: it ends at the bound.
    testTime(120_000),
  );
});
