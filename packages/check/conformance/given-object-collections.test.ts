// Spec: k.given, clause "`const out = [1, 2].map((n) => ({ n, r: rr() }))` with `use(out.length)`, `const ys: { id: number; r: R }[] = []` with `ys.push({ id: 1, r: rr() })` and `use(ys.length)`, `const m = new Map<string, { r: R }>()` with `m.set('a', { r: rr() })` and `use(m.size)`, and `const cfg: { writes: Map<string, R> } = { writes: new Map() }` with `cfg.writes.set('a', rr())` and `use(cfg.writes.size)` are one E1453 each at the name, k.stored's message; that `out` followed by `for (const o of out) if (!o.r.ok) return o.r` is none; `const jobs = [1, 2].map((n) => ({ n, done: save() }))` with `use(jobs.length)` is none."
// k.given Containers "A collection, `Signal` or index signature (k.stored Keeps) of an object type, a default library's aside, with a property whose type is direct and keeps a `Result` is direct too … A name whose written type keeps a carrier and whose initializer is an object literal with a property that meets a type keeping one … is a place, as the unwritten form is."
// k.given Not held "a promise in a property of an object in a collection (`{ id: string; done: Promise<void> }[]`): its rejection still reaches Run time".
// The type pass is on. Fixtures are statements of an exported `async function f()` in `modules/m/a.ts` after the declarations of stored-support.ts; `R` is clause 2's `Result`, a local alias.
// Reading: "k.stored's message" for a name with uses is `Result's failure not read: return r, or use r.error` (k.stored Refusals).
import { describe, test } from "vitest";
import { CHECK_CASE_BOUND } from "./check-time.ts";
import { NOT_READ, R, expectDiags, expectNone, inFn, proj, want } from "./stored-support.ts";

const ALIAS = `type R = ${R}\n`;
const f = (body: string): string => inFn(body, ALIAS);

/** The case, its statements, the text at the declared name. */
const REFUSED: readonly (readonly [string, string, string])[] = [
  [
    "a `map` making objects with a `Result`",
    "const out = [1, 2].map((n) => ({ n, r: rr() }))\nuse(out.length)",
    "out = [1, 2]",
  ],
  [
    "an annotated array pushed to",
    "const ys: { id: number; r: R }[] = []\nys.push({ id: 1, r: rr() })\nuse(ys.length)",
    "ys: {",
  ],
  ["a `Map` of objects", "const m = new Map<string, { r: R }>()\nm.set('a', { r: rr() })\nuse(m.size)", "m = new Map"],
  [
    "an annotated object literal holding a `Map`",
    "const cfg: { writes: Map<string, R> } = { writes: new Map() }\ncfg.writes.set('a', rr())\nuse(cfg.writes.size)",
    "cfg: {",
  ],
];

describe("k.given Containers: a collection of objects with a direct `Result` property is a place", () => {
  for (const [label, body, at] of REFUSED)
    test(
      `${label}: \`${body.split("\n").join("` with `")}\` is one E1453 at the name, message \`${NOT_READ}\``,
      () => {
        expectDiags(proj(f(body)), [want("E1453", at, NOT_READ)], label);
      },
      CHECK_CASE_BOUND,
    );

  test(
    "that `out` followed by `for (const o of out) if (!o.r.ok) return o.r` is none",
    () => {
      expectNone(
        proj(f("const out = [1, 2].map((n) => ({ n, r: rr() }))\nfor (const o of out) if (!o.r.ok) return o.r")),
      );
    },
    CHECK_CASE_BOUND,
  );

  test(
    "`const jobs = [1, 2].map((n) => ({ n, done: save() }))` with `use(jobs.length)` is none",
    () => {
      expectNone(proj(f("const jobs = [1, 2].map((n) => ({ n, done: save() }))\nuse(jobs.length)")));
    },
    CHECK_CASE_BOUND,
  );
});
