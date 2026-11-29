// Spec: k.given, clause "In `modules/m/a.ts`, with `save` typed `() => Promise<void>`, `function ignore(_p: unknown): void {}` and `function hand<T>(_x: T): void {}` in `modules/m/h.ts`: `ignore(save())`, `hand(save())`, `String(save())` and `ignore(Promise.all([save()]))` are one E1456 each at the argument, message `promise given where its type is lost: await it, or type the parameter as a promise`."
// Spec: k.given, clause "With `rr` typed `() => Result<number, KeelError<'m.t', null>>` and `prr` its `async` twin: `ignore(rr())` is one E1453 at the argument, message `Result given where its type is lost: read its error, or type the parameter as a Result`; `const ps: Promise<unknown>[] = []` with `ps.push(prr())` and `await Promise.all(ps)` is one E1453 at `prr`, that message, and no E1456."
// Spec: k.given, clause "`function f(): unknown { return save() }` is one E1456 at `save`; `function keep(p: Promise<void>) { return p }` with `await keep(save())` is none."
// Spec: k.given, clause "`signal<Promise<void> | null>(null).set(save())` and `use([save()].length)` are one E1456 each, at `signal` and at `[`, message `promise not awaited, returned or passed on`."
// k.given Lost "A value that keeps a carrier and is no use of a place (a call, a `new`, a literal holding one), where the type it meets keeps none, is reported at the value: `unknown`, `any`, `object`, a type parameter the result does not carry, `Promise<unknown>` for a promise of a `Result`."
// Seed 1337 (the property below). The type pass is on. `ignore` and `hand` are functions of `modules/m/h.ts`, as the clause places them; each statement is in an exported `async function f()` of `modules/m/a.ts`, and the two function declarations of the third clause are top-level statements there.
// "At the argument" is the first character of the argument: `save`, `rr`, and `Promise` for `Promise.all([save()])`.
// Beyond the clauses, from k.given Lost's list of types that keep none: `object`, a parameter written `any`, and an array with no written type, whose `push` takes `any`.
import fc from "fast-check";
import { describe, test } from "vitest";
import { CHECK_CASE_BOUND } from "./check-time.ts";
import {
  A,
  LOST,
  RESULT_LOST,
  RESULT_STORED_LOST,
  RETURNED_LOST,
  STORED_LOST,
  SEED,
  SIGNAL,
  STATEMENT,
  TAKEN,
  expectDiags,
  expectNone,
  file,
  inFn,
  proj,
  top,
  want,
} from "./stored-support.ts";

const H = file(
  "modules/m/h.ts",
  "export function ignore(_p: unknown): void {}\nexport function hand<T>(_x: T): void {}\n",
);
const IMPORT_H = "import { hand, ignore } from './h.ts'\n";
const given = (body: string) => proj(inFn(body, IMPORT_H), A, [H]);

describe("k.given Lost: a promise or a `Result` given where the type it meets keeps none", () => {
  for (const [stmt, arg] of [
    ["ignore(save())", "save())"],
    ["hand(save())", "save())"],
    ["String(save())", "save())"],
    ["ignore(Promise.all([save()]))", "Promise.all([save()])"],
  ] as const) {
    test(
      `\`${stmt}\` is one E1456 at the argument, message \`${LOST}\``,
      () => {
        expectDiags(given(stmt), [want("E1456", arg, LOST)]);
      },
      CHECK_CASE_BOUND,
    );
  }

  test(
    `\`ignore(rr())\` is one E1453 at the argument, message \`${RESULT_LOST}\``,
    () => {
      expectDiags(given("ignore(rr())"), [want("E1453", "rr())", RESULT_LOST)]);
    },
    CHECK_CASE_BOUND,
  );

  test(
    "`const ps: Promise<unknown>[] = []` with `ps.push(prr())` and `await Promise.all(ps)` is one E1453 at `prr`, that message, and no E1456",
    () => {
      expectDiags(given("const ps: Promise<unknown>[] = []\nps.push(prr())\nawait Promise.all(ps)"), [
        want("E1453", "prr())", RESULT_LOST),
      ]);
    },
    CHECK_CASE_BOUND,
  );

  test(
    `\`function f(): unknown { return save() }\` is one E1456 at \`save\`, message \`${RETURNED_LOST}\``,
    () => {
      expectDiags(proj(top("function f(): unknown { return save() }")), [want("E1456", "save() }", RETURNED_LOST)]);
    },
    CHECK_CASE_BOUND,
  );

  for (const [stmt, code, arg, message] of [
    ["let p: unknown = save()\nawait p", "E1456", "save()", STORED_LOST],
    ["let r: unknown = rr()\nuse(r)", "E1453", "rr()", RESULT_STORED_LOST],
    ["const o: { x: unknown } = { x: 1 }\no.x = save()\nuse(o)", "E1456", "save()", STORED_LOST],
  ] as const) {
    test(
      `k.given Lost, a value that initializes or is assigned to a name or property whose written type keeps none: \`${stmt.split("\n").join("`, `")}\` is one ${code} at the value, message \`${message}\``,
      () => {
        expectDiags(proj(inFn(stmt)), [want(code, arg, message)]);
      },
      CHECK_CASE_BOUND,
    );
  }

  test(
    "`function keep(p: Promise<void>) { return p }` with `await keep(save())` is none",
    () => {
      expectNone(proj(top("function keep(p: Promise<void>) { return p }\nawait keep(save())")));
    },
    CHECK_CASE_BOUND,
  );

  test(
    "`signal<Promise<void> | null>(null).set(save())` is one E1456 at `signal`, message `promise not awaited, returned or passed on`",
    () => {
      expectDiags(proj(inFn("signal<Promise<void> | null>(null).set(save())", SIGNAL)), [
        want("E1456", "signal<Promise<void> | null>(null).set", STATEMENT),
      ]);
    },
    CHECK_CASE_BOUND,
  );

  test(
    "`use([save()].length)` is one E1456 at `[`, message `promise not awaited, returned or passed on`",
    () => {
      expectDiags(proj(inFn("use([save()].length)")), [want("E1456", "[save()].length", STATEMENT)]);
    },
    CHECK_CASE_BOUND,
  );

  for (const [name, head, stmt, arg] of [
    [
      "a parameter typed `object`: `hold(save())` with `hold` declared `(o: object) => void`",
      "declare const hold: (o: object) => void\n",
      "hold(save())",
      "save())",
    ],
    [
      "a parameter written `any`: `loose(save())` in a file E1456 reads",
      `declare const loose: (x: ${"an" + "y"}) => void\n`,
      "loose(save())",
      "save())",
    ],
    [
      "an array with no written type: `const xs = []` with `xs.push(save())` and `use(xs.length)`",
      "",
      "const xs = []\nxs.push(save())\nuse(xs.length)",
      "save())",
    ],
  ] as const) {
    test(
      `k.given Lost, ${name}, is one E1456 at the argument, message \`${LOST}\``,
      () => {
        expectDiags(proj(inFn(stmt, head)), [want("E1456", arg, LOST)]);
      },
      CHECK_CASE_BOUND,
    );
  }

  test(
    "for any generated callee name and any generated parameter type that keeps none (`unknown`, an uncarried type parameter, `object`), a promise given to it is one E1456 at the argument with the lost-type message and a `Result` one E1453; given to a parameter typed as the carrier and returned there, none",
    () => {
      const callee = fc.stringMatching(/^[a-z]{4,8}$/).filter((n) => !TAKEN.includes(n));
      fc.assert(
        fc.property(callee, fc.constantFrom("unknown", "T", "object"), (c, ty) => {
          const generic = ty === "T" ? "<T>" : "";
          const lose = file("modules/m/h.ts", `export function ${c}${generic}(_x: ${ty}): void {}\n`);
          const imp = `import { ${c} } from './h.ts'\n`;
          expectDiags(proj(inFn(`${c}(save())`, imp), A, [lose]), [want("E1456", "save())", LOST)], `${c} ${ty}`);
          expectDiags(proj(inFn(`${c}(rr())`, imp), A, [lose]), [want("E1453", "rr())", RESULT_LOST)], `${c} ${ty}`);
          const keeps = file("modules/m/h.ts", `export function ${c}(x: Promise<void>): Promise<void> { return x }\n`);
          expectNone(proj(inFn(`await ${c}(save())`, imp), A, [keeps]), `${c} keeps`);
        }),
        { seed: SEED, numRuns: 6 },
      );
    },
    CHECK_CASE_BOUND,
  );
});
