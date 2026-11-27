// Spec: k.failures, Floating promises 1 "a promise or promise array that is an expression statement's value, through parentheses, `void`, each comma operand, each branch of `?:`, `&&`, `||` and `??`, each element of an array literal and each property value of an object literal, and the operand of `void` anywhere and of `!` and `typeof` anywhere when every member of its type is a promise (`typeof m === 'boolean'` on a `boolean | Promise<boolean>` tests it), in a statement E1453 does not report; inside an `await` operand, each comma operand but the last and each `void` operand: `promise not awaited, returned or passed on`;"
// Spec: k.failures, Floating promises 3 "a function returning a promise, an object literal's method among them, given as a call's argument, a JSX attribute's value, an object literal's property or method, an array literal's element, or assigned to a property, where the type it meets is a function type, a union whose members with a call signature are function types (`EventListenerOrEventListenerObject`), or a property named `on…` of a DOM object typed `((ev) => any) | null` (`el.onclick`), with no return type holding a promise or being `any`, nor a type parameter the callee does not also return, or `unknown`, but in a type declared in a file E1456 reads (a project's `run<T>(f: () => T): void` or `drop(f: () => unknown)`, not `wrap<T>(f: () => T): T`); an overload of the callee that declares a listener type at the argument counts as meeting it: `async function given where its promise is dropped`;"
// Seed 1337 (the properties below). The type pass is on. Fixtures are source text in `modules/m/a.server.ts`, declared with `HEAD` of failures-support.ts plus the declarations each case names.
// Boundary 1: `!` and `typeof` are judged only on a value that is only a promise. A value typed `Promise<T>` is refused; a union `Promise<T> | undefined` (the optional-promise shape, `if (!maybeSave())`) is not judged by this sentence, and `void` is judged on it. The union cases assert what the sentence says; that a promise reaching `if (!maybeSave())` and dropped is then not refused is reported to the caller, not asserted away.
// Boundary 2: a type parameter the callee also returns counts as passed on, so the callback is not refused at the callback; the ignored call is refused as the promise it returns (rule 1).
// ASSUMPTION (spec silent): a call with an explicit type argument, `wrap<void>(async () => {})` and `wrap<unknown>(async () => {})`, is asserted to be one E1456 (Principle: no form discards a failure); the sentence judges the declared `() => T`, which `wrap<void>` instantiates to a function that drops its promise and returns nothing.
// ASSUMPTION (spec silent on the position): the count of E1456 is asserted for the forms below, and the position only where the clause names it.
import fc from "fast-check";
import { describe, expect, test } from "vitest";
import { CHECK_CASE_BOUND } from "./check-time.ts";
import { DROPPED, HEAD, MSG, PATH, SEED, at, diagsOf, file, manifest, of } from "./failures-support.ts";

const DECLS = `declare const maybeSave: () => Promise<void> | undefined
declare const m: boolean | Promise<boolean>
declare function wrap<T>(f: () => T): T
declare function wrapOpt<T>(f: () => T): T | undefined
declare function wrapAll<T>(f: () => T): T[]
declare function box<T>(f: () => T): { value: T }
declare function runT<T>(f: () => T): void
`;
const inFn = (body: string, async = true): string =>
  `${HEAD}${DECLS}export ${async ? "async " : ""}function f() {\n  ${body.split("\n").join("\n  ")}\n}\n`;
const e1456 = (body: string, async = true) => of(diagsOf([manifest(), file(PATH, inFn(body, async))]), "E1456");

describe("k.failures Floating promises 1: `!` and `typeof` are judged only on a value that is only a promise", () => {
  const ONLY_PROMISE: readonly string[] = [
    "if (!save()) { use(1) }",
    "const flag = !save()\nuse(flag)",
    "use(typeof save() === 'string')",
    "use(!save())",
    "while (typeof save() === 'string') { use(1) }",
  ];
  for (const body of ONLY_PROMISE) {
    test(
      `\`${body.split("\n")[0]}\` tests a value typed \`Promise<void>\`: one E1456, message \`${MSG}\``,
      () => {
        const d = e1456(body);
        expect(d, body).toHaveLength(1);
        expect(d[0]?.message).toBe(MSG);
        expect(d[0]?.line).toBe(at(inFn(body), "save()").line);
      },
      CHECK_CASE_BOUND,
    );
  }

  const UNION: readonly string[] = [
    "if (!maybeSave()) { use(1) }",
    "use(!maybeSave())",
    "use(typeof maybeSave() === 'undefined')",
    "use(typeof m === 'boolean')",
    "!maybeSave()",
  ];
  for (const body of UNION) {
    test(
      `\`${body}\` tests a value typed \`Promise<void> | undefined\` or \`boolean | Promise<boolean>\`, not only a promise: none`,
      () => {
        expect(e1456(body), body).toEqual([]);
      },
      CHECK_CASE_BOUND,
    );
  }

  test(
    "a union holding a promise is still a promise where the sentence does not narrow it: `maybeSave()` as a statement and `void maybeSave()` are one E1456 each, and `await maybeSave()` none",
    () => {
      expect(e1456("maybeSave()")).toHaveLength(1);
      expect(e1456("void maybeSave()")).toHaveLength(1);
      expect(e1456("await maybeSave()")).toEqual([]);
    },
    CHECK_CASE_BOUND,
  );

  test(
    "for any generated operator and operand, `!`/`typeof` of a value that is only a promise is one E1456 and of one that is a union with `undefined` or `boolean` none",
    () => {
      fc.assert(
        fc.property(
          fc.constantFrom("!", "typeof "),
          fc.constantFrom(["save()", 1], ["load()", 1], ["later()", 1], ["maybeSave()", 0], ["m", 0]),
          (op, [operand, expected]) => {
            expect(e1456(`use(${op}${operand})`).length, `${op}${operand}`).toBe(expected);
          },
        ),
        { seed: SEED, numRuns: 20 },
      );
    },
    CHECK_CASE_BOUND,
  );
});

describe("k.failures Floating promises 3: a type parameter the callee also returns counts as passed on, and the promise cannot vanish through it", () => {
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
    "`runT(async () => {})` with `runT<T>(f: () => T): void` is one E1456 at the callback, message `async function given where its promise is dropped`",
    () => {
      const d = e1456("runT(async () => {})");
      expect(d).toHaveLength(1);
      expect(d[0]?.message).toBe(DROPPED);
    },
    CHECK_CASE_BOUND,
  );

  const IGNORED: readonly (readonly [string, string])[] = [
    ["`void wrap(async () => {})`", "void wrap(async () => {})"],
    ["`(wrap(async () => {}))`", "(wrap(async () => {}))"],
    ["`x && wrap(async () => {})`", "if (use) { use && wrap(async () => {}) }"],
    ["`wrapOpt(async () => {})` returning `T | undefined`", "wrapOpt(async () => {})"],
    ["`wrapAll(async () => {})` returning `T[]`", "wrapAll(async () => {})"],
    ["an unread binding `const p = wrap(async () => {})`", "const p = wrap(async () => {})"],
    ["a call in a function that is not `async`", "wrap(async () => {})"],
  ];
  for (const [name, body] of IGNORED) {
    test(
      `${name}: the ignored result is one E1456 whose message is not the callback's`,
      () => {
        const d = e1456(body, name !== "a call in a function that is not `async`");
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
    "the result read, returned, awaited or passed on is none: `const p = wrap(async () => {}); use(p)`, `return wrap(async () => {})`, `await wrap(async () => {})` and `use(wrap(async () => {}))`",
    () => {
      for (const body of [
        "const p = wrap(async () => {})\nuse(p)",
        "return wrap(async () => {})",
        "await wrap(async () => {})",
        "use(wrap(async () => {}))",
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
        const d = e1456(`wrap<${arg}>(async () => {})`);
        expect(d, arg).toHaveLength(1);
      },
      CHECK_CASE_BOUND,
    );
  }

  test(
    "`box(async () => {})` with `box<T>(f: () => T): { value: T }` returns the promise inside an object the statement drops: one E1456, the promise does not vanish through a type parameter the callee returns",
    () => {
      // ASSUMPTION (spec silent): "a type parameter the callee also returns" is read as the callee's result holding T, and the Principle (no form discards a failure) is asserted for it; the sentence names no rule that judges the dropped object.
      const d = e1456("box(async () => {})");
      expect(d).toHaveLength(1);
    },
    CHECK_CASE_BOUND,
  );

  test(
    "for any generated async callback body, `wrap(…)` as a statement is one E1456 (the promise is the call's value) and never none",
    () => {
      fc.assert(
        fc.property(
          fc.constantFrom("{}", "{ await save() }", "{ use(1) }", "{ await later() }"),
          fc.constantFrom("wrap", "(wrap)", "void wrap"),
          (cb, callee) => {
            const body = `${callee}(async () => ${cb})`;
            const d = e1456(body);
            expect(d.length, body).toBeGreaterThanOrEqual(1);
            expect(
              d.some((x) => x.message === MSG),
              body,
            ).toBe(true);
          },
        ),
        { seed: SEED, numRuns: 12 },
      );
    },
    CHECK_CASE_BOUND,
  );
});
