// Spec: k.given, clause "With `R` clause 2's `Result`: `const sink: (r: R) => void = () => {}`, `each(() => {})` with `each` declared `(f: (r: R) => void) => void`, and `const t: Taker = { take() {} }` with `interface Taker { take(r: R): void }` are one E1453 each at the function, the undeclared message; `each((r) => {})` is one E1453 at `r`, the parameter message, and `each((r) => { if (!r.ok) use(r.error) })` none; `sink(rr())` with `declare function sink(r: R): void` is none."
// k.given Parameters "a function literal, an object literal's method, or a method of a class that implements or extends a type, is held to the function type it meets when that type is declared outside the default library: a parameter of the function with no written type that takes a direct type from it is a place, and where that type has a parameter of direct type for which the function declares none, a rest parameter aside, the function is reported at its first character: E1456 `function takes a promise and declares no parameter: declare it, then await or return it`, E1453 `function takes a Result and declares no parameter: declare it, then read its error`."
// k.given Not held "a carrier given to a function declared with no body in a file E1456 reads (`declare function sink(r: R): void`, an interface's method the file does not implement): no body is there to judge".
// Seed 1337 (the property below). The type pass is on. Fixtures are top-level statements of `modules/m/a.ts` after the declarations of stored-support.ts; `R` is clause 2's `Result`, written as a local alias.
// Reading of the law (item: any function type keeping a carrier): the function type is one declared in the file, a `const`'s written type, a declared callee's parameter, or an interface's method, with a parameter of direct type (`R`, `R | undefined`, `Promise<void>`, `Promise<void> | undefined`) after up to two `number` parameters; a literal that declares none of them is refused at its first character with the undeclared message of its carrier, and one that declares them all and reads the carrier is none. A promise parameter's function type returns `Promise<void>`, so the reading literal (`async`) is not k.floating 3's dropped function.
import fc from "fast-check";
import { describe, test } from "vitest";
import { CHECK_CASE_BOUND } from "./check-time.ts";
import { R, RESULT_PARAMETER, SEED, expectDiags, expectNone, proj, top, want } from "./stored-support.ts";

const UNDECLARED_RESULT = "function takes a Result and declares no parameter: declare it, then read its error";
const UNDECLARED_PROMISE = "function takes a promise and declares no parameter: declare it, then await or return it";
const ALIAS = `type R = ${R}\n`;
const EACH = `${ALIAS}declare const each: (f: (r: R) => void) => void\n`;

describe("k.given Parameters: a function is held to the function type it meets", () => {
  test(
    `\`const sink: (r: R) => void = () => {}\` is one E1453 at the function, message \`${UNDECLARED_RESULT}\``,
    () => {
      expectDiags(proj(top("const sink: (r: R) => void = () => {}", ALIAS)), [
        want("E1453", "() => {}", UNDECLARED_RESULT),
      ]);
    },
    CHECK_CASE_BOUND,
  );

  test(
    `\`each(() => {})\` with \`each\` declared \`(f: (r: R) => void) => void\` is one E1453 at the function, message \`${UNDECLARED_RESULT}\``,
    () => {
      expectDiags(proj(top("each(() => {})", EACH)), [want("E1453", "() => {})", UNDECLARED_RESULT)]);
    },
    CHECK_CASE_BOUND,
  );

  test(
    `\`const t: Taker = { take() {} }\` with \`interface Taker { take(r: R): void }\` is one E1453 at the function, message \`${UNDECLARED_RESULT}\``,
    () => {
      const head = `${ALIAS}interface Taker { take(r: R): void }\n`;
      expectDiags(proj(top("const t: Taker = { take() {} }", head)), [want("E1453", "take() {}", UNDECLARED_RESULT)]);
    },
    CHECK_CASE_BOUND,
  );

  test(
    `\`each((r) => {})\` is one E1453 at \`r\`, message \`${RESULT_PARAMETER}\``,
    () => {
      expectDiags(proj(top("each((r) => {})", EACH)), [want("E1453", "r) => {})", RESULT_PARAMETER)]);
    },
    CHECK_CASE_BOUND,
  );

  test(
    "`each((r) => { if (!r.ok) use(r.error) })` is none",
    () => {
      expectNone(proj(top("each((r) => { if (!r.ok) use(r.error) })", EACH)));
    },
    CHECK_CASE_BOUND,
  );

  test(
    "`sink(rr())` with `declare function sink(r: R): void` is none",
    () => {
      expectNone(proj(top("sink(rr())", `${ALIAS}declare function sink(r: R): void\n`)));
    },
    CHECK_CASE_BOUND,
  );
});

/** A parameter type of direct type, the code its undeclared form is, the read a literal makes of `x`, and the return type of its function type. */
const CARRIERS: readonly (readonly [string, "E1453" | "E1456", string, string, string])[] = [
  ["R", "E1453", UNDECLARED_RESULT, "{ if (!x.ok) use(x.error) }", "void"],
  ["R | undefined", "E1453", UNDECLARED_RESULT, "{ if (x !== undefined && !x.ok) use(x.error) }", "void"],
  ["Promise<void>", "E1456", UNDECLARED_PROMISE, "{ await x }", "Promise<void>"],
  ["Promise<void> | undefined", "E1456", UNDECLARED_PROMISE, "{ await x }", "Promise<void>"],
];
/** Where a function literal meets the function type `FT`: the declarations, the statement holding the literal `LIT`. */
const MEETS: readonly (readonly [string, string, string])[] = [
  ["a `const`'s written type", "type FT = SIG\n", "const sink: FT = LIT"],
  ["a declared callee's parameter", "type FT = SIG\ndeclare const each: (f: FT) => void\n", "each(LIT)"],
  [
    "a callee declared in the file with a body",
    "type FT = SIG\nexport function run(f: FT): FT { return f }\n",
    "run(LIT)",
  ],
];

describe("k.given Parameters: the law of the undeclared parameter", () => {
  test(
    "for any function type declared in the file that keeps a carrier in a parameter, a literal that declares no parameter for it is one diagnostic at its first character, the undeclared message of that carrier, and a literal that declares and reads the parameter is none",
    () => {
      fc.assert(
        fc.property(
          fc.constantFrom(...CARRIERS),
          fc.constantFrom(...MEETS),
          fc.nat({ max: 2 }),
          fc.nat({ max: 2 }),
          ([type, code, message, read, ret], [where, decls, stmt], lead, given) => {
            const names = Array.from({ length: lead }, (_, i) => `a${i}`);
            const sig = `(${[...names.map((n) => `${n}: number`), `x: ${type}`].join(", ")}) => ${ret}`;
            const head = `${ALIAS}${decls.split("SIG").join(sig)}`;
            const prefix = ret === "void" ? "" : "async ";
            const refused = `${prefix}(${names.slice(0, Math.min(given, lead)).join(", ")}) => {}`;
            const accepted = `${prefix}(${[...names, "x"].join(", ")}) => ${read}`;
            const label = `${where}, ${sig}`;
            expectDiags(
              proj(top(stmt.split("LIT").join(refused), head)),
              [want(code, refused, message)],
              `${label}: ${refused}`,
            );
            expectNone(proj(top(stmt.split("LIT").join(accepted), head)), `${label}: ${accepted}`);
          },
        ),
        { seed: SEED, numRuns: 10 },
      );
    },
    CHECK_CASE_BOUND,
  );
});
