// Spec: k.stored, clause "With `rr` typed `() => Result<number, KeelError<'m.t', null>>` and `prr` its `async` twin: `const rs: Result<number, KeelError<'m.t', null>>[] = []` with `rs.push(rr())` and `use(rs.length)` is one E1453 at `rs`, message `Result's failure not read: return r, or use r.error`; so are `let last = rr()` with `use(typeof last)`, at `last`; `const o: { r?: Result<number, KeelError<'m.t', null>> } = {}` with `o.r = rr()` and `use(o)`, at `o`; and `const ps: Promise<Result<number, KeelError<'m.t', null>>>[] = []` with `ps.push(prr())` and `use(ps.length)`, at `ps`."
// Spec: k.stored, clause "`const rs = await Promise.all([prr(), prr()])` followed by `use(rs.every((r) => r.ok))`, or by `use(rs.every((r) => r))`, is one E1453 at `rs`; followed by `for (const r of rs) if (!r.ok) return r`, by `return rs.map((r) => (r.ok ? null : r.error))`, or by `const bad = rs.find((r) => !r.ok)` and `if (bad !== undefined) return bad`, none."
// k.stored Refusals "A promise: E1456. A `Result`, or a promise of one: E1453."
// Seed 1337 (the property below). The type pass is on. Each fixture is the clause's statements in an exported `async function f()` of `modules/m/a.ts`.
// The whole list of E1456 and E1453 is asserted, so a stored promise of a `Result` is one E1453 and no E1456.
import fc from "fast-check";
import { describe, test } from "vitest";
import { CHECK_CASE_BOUND } from "./check-time.ts";
import { NOT_READ, R, SEED, expectDiags, expectNone, inFn, proj, want } from "./stored-support.ts";

const STORES: readonly (readonly [string, string])[] = [
  [`const rs: ${R}[] = []\nrs.push(rr())\nuse(rs.length)`, `rs: ${R}[]`],
  ["let last = rr()\nuse(typeof last)", "last = rr()"],
  [`const o: { r?: ${R} } = {}\no.r = rr()\nuse(o)`, "o: { r?"],
  [`const ps: Promise<${R}>[] = []\nps.push(prr())\nuse(ps.length)`, "ps: Promise<"],
];
const BATCH = "const rs = await Promise.all([prr(), prr()])";
const AT_RS = "rs = await";

describe("k.stored: a `Result` stored where nothing reads its failure", () => {
  for (const [body, name] of STORES) {
    test(
      `\`${body.split("\n").join("`, `")}\` is one E1453 at the declared name, message \`${NOT_READ}\``,
      () => {
        expectDiags(proj(inFn(body)), [want("E1453", name, NOT_READ)]);
      },
      CHECK_CASE_BOUND,
    );
  }

  for (const reader of ["use(rs.every((r) => r.ok))", "use(rs.every((r) => r))"]) {
    test(
      `\`${BATCH}\` followed by \`${reader}\` is one E1453 at \`rs\`, message \`${NOT_READ}\``,
      () => {
        expectDiags(proj(inFn(`${BATCH}\n${reader}`)), [want("E1453", AT_RS, NOT_READ)]);
      },
      CHECK_CASE_BOUND,
    );
  }

  for (const reader of [
    "for (const r of rs) if (!r.ok) return r",
    "return rs.map((r) => (r.ok ? null : r.error))",
    "const bad = rs.find((r) => !r.ok)\nif (bad !== undefined) return bad",
  ]) {
    test(
      `\`${BATCH}\` followed by \`${reader.split("\n").join("` and `")}\` is none`,
      () => {
        expectNone(proj(inFn(`${BATCH}\n${reader}`)));
      },
      CHECK_CASE_BOUND,
    );
  }

  test(
    "for any generated batch size and any generated callback that reads only `ok` or `value`, the batch is one E1453 at `rs`, message `Result's failure not read: return r, or use r.error`, and a callback that reads `error` makes it none",
    () => {
      fc.assert(
        fc.property(
          fc.integer({ min: 1, max: 4 }),
          fc.constantFrom(
            "use(rs.every((r) => r.ok))",
            "use(rs.some((r) => !r.ok))",
            "use(rs.filter((r) => r.ok).length)",
            "use(rs.length)",
          ),
          (n, blind) => {
            const batch = `const rs = await Promise.all([${Array.from({ length: n }, () => "prr()").join(", ")}])`;
            expectDiags(proj(inFn(`${batch}\n${blind}`)), [want("E1453", AT_RS, NOT_READ)], blind);
            expectNone(proj(inFn(`${batch}\n${blind}\nrs.forEach((r) => { if (!r.ok) use(r.error) })`)), blind);
          },
        ),
        { seed: SEED, numRuns: 6 },
      );
    },
    CHECK_CASE_BOUND,
  );
});
