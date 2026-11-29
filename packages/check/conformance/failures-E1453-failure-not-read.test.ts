// Spec: k.failures, clause "In `async function f()` with `load` typed `() => Promise<Result<number, KeelError>>`: `const r = await load(); if (!r.ok) return`, `const r = await load(); if (r.ok) use(r.value)`, `const r = await load(); if (!r.ok) { void r.error }`, `const r = await load(); if (!r.ok) { const e = r.error }` with `e` unread, and `const { ok, value } = await load()` with both names read are one E1453 each at `r` or the pattern, and `if ((await load()).ok) use(1)` one at `(`, message `Result's failure not read: return r, or use r.error`."
// Spec: k.failures, clause "With that `r`: `if (!r.ok) return r`, `if (!r.ok) show(r.error.code)`, `if (!r.ok && r.error.code === 'keel.notFound') use(0)`, `if (!r.ok) switch (r.error.code) { default: use(0) }`, `keep(r)` with `keep` declared `(x: Result<number, KeelError>) => void`, and `const { ok, error } = await load()` followed by `if (!ok) show(error)` are no E1453; `drop(r)` as the only use of `r`, with `function drop(_x: unknown): void {}`, is one E1453 at `r`."
// Seed 1337 (the properties). The type pass is on. Fixtures are source text in `modules/m/a.server.ts` of an in-memory project; `load`, `use`, `show` and `keep` are `declare`d, and `drop` is the function the clause writes.
// ASSUMPTION (spec silent): "at `r` or the pattern" is the line and column of the bound name (`r`) or of the `{` of the pattern; "at `(`" is the first character of the expression statement's `(`. "no E1453" is no E1453 of any message.
// ASSUMPTION (spec silent): the rule's fix, if check offers one, must leave a file that compiles (no E1751 it added: the fixture's `KeelError` is TS2314 in this repository and `const { ok, value }` of a union is TS2339, both in the file before the fix) and holds no E1453 (k.failures Fixes: "No fix check offers writes a failure nothing reads").
import { check } from "@keel/check";
import fc from "fast-check";
import { describe, expect, test } from "vitest";
import { applyFix } from "./E1258-support.ts";
import { CHECK_CASE_BOUND } from "./check-time.ts";
import { HEAD, PATH, SEED, at, file, manifest, of } from "./failures-support.ts";

const MSG = "Result's failure not read: return r, or use r.error";
const HEAD2 = `${HEAD}declare const show: (c: unknown) => void\ndeclare const keep: (x: Result<number, KeelError>) => void\nfunction drop(_x: unknown): void {}\n`;
const wrap = (body: string): string => `${HEAD2}export async function f() {\n  ${body}\n}\n`;
const run = (source: string) => check([manifest(), file(PATH, source)], {}).diagnostics;
const e1453 = (source: string) => of(run(source), "E1453");

describe("k.failures Taking a failure: a `Result` whose failure nothing reads", () => {
  const NOT_READ: readonly (readonly [string, string])[] = [
    ["const r = await load(); if (!r.ok) return", "r = await"],
    ["const r = await load(); if (r.ok) use(r.value)", "r = await"],
    ["const r = await load(); if (!r.ok) { void r.error }", "r = await"],
    ["const r = await load(); if (!r.ok) { const e = r.error }", "r = await"],
    ["const { ok, value } = await load(); if (ok) use(value)", "{ ok, value }"],
  ];
  for (const [body, anchor] of NOT_READ) {
    test(
      `\`${body}\` is one E1453 at the name or pattern, message \`${MSG}\``,
      () => {
        const src = wrap(body);
        const d = e1453(src);
        expect(d).toHaveLength(1);
        expect(d[0]?.message).toBe(MSG);
        expect(d[0]?.path).toBe(PATH);
        expect({ line: d[0]?.line, col: d[0]?.col }).toEqual(at(src, anchor));
      },
      CHECK_CASE_BOUND,
    );
  }

  test(
    "`if ((await load()).ok) use(1)` is one E1453 at `(`, message `Result's failure not read: return r, or use r.error`",
    () => {
      const src = wrap("if ((await load()).ok) use(1)");
      const d = e1453(src);
      expect(d).toHaveLength(1);
      expect(d[0]?.message).toBe(MSG);
      expect({ line: d[0]?.line, col: d[0]?.col }).toEqual(at(src, "(await load())"));
    },
    CHECK_CASE_BOUND,
  );

  test(
    "`if (!r.ok) return r`, `if (!r.ok) show(r.error.code)`, `if (!r.ok && r.error.code === 'keel.notFound') use(0)`, `if (!r.ok) switch (r.error.code) { default: use(0) }`, `keep(r)` with `keep` declared `(x: Result<number, KeelError>) => void`, and `const { ok, error } = await load()` followed by `if (!ok) show(error)` are no E1453",
    () => {
      const BODIES = [
        "const r = await load(); if (!r.ok) return r",
        "const r = await load(); if (!r.ok) show(r.error.code)",
        "const r = await load(); if (!r.ok && r.error.code === 'keel.notFound') use(0)",
        "const r = await load(); if (!r.ok) switch (r.error.code) { default: use(0) }",
        "const r = await load(); keep(r)",
        "const { ok, error } = await load(); if (!ok) show(error)",
      ];
      for (const body of BODIES) expect(e1453(wrap(body)), body).toEqual([]);
    },
    CHECK_CASE_BOUND,
  );

  test(
    "`drop(r)` as the only use of `r`, with `function drop(_x: unknown): void {}`, is one E1453 at `r`",
    () => {
      const src = wrap("const r = await load(); drop(r)");
      const d = e1453(src);
      expect(d).toHaveLength(1);
      expect({ line: d[0]?.line, col: d[0]?.col }).toEqual(at(src, "r = await"));
    },
    CHECK_CASE_BOUND,
  );

  test(
    "for any generated binding name, a failed branch that reads `error` (a call argument, a return, a throw, a `code` comparison) is none, and one that reads only `ok` or `value` is one E1453",
    () => {
      const name = fc
        .stringMatching(/^[a-z]{2,6}$/)
        .filter(
          (v) =>
            ![
              "use",
              "show",
              "keep",
              "drop",
              "load",
              "void",
              "const",
              "return",
              "report",
              "save",
              "later",
              "async",
              "await",
              "if",
              "in",
              "of",
              "do",
              "for",
              "let",
              "var",
              "new",
              "try",
              "case",
              "else",
              "this",
              "with",
              "enum",
              "null",
              "true",
              "type",
              "from",
              "yield",
            ].includes(v),
        );
      fc.assert(
        fc.property(name, (n) => {
          for (const reads of [
            `if (!${n}.ok) show(${n}.error)`,
            `if (!${n}.ok) return ${n}`,
            `if (!${n}.ok) throw ${n}.error`,
            `if (!${n}.ok && ${n}.error.code === 'a.b') use(0)`,
          ]) {
            expect(e1453(wrap(`const ${n} = await load(); ${reads}`)), reads).toEqual([]);
          }
          for (const drops of [
            `if (!${n}.ok) return`,
            `if (${n}.ok) use(${n}.value)`,
            `if (!${n}.ok) { void ${n}.error }`,
          ]) {
            const d = e1453(wrap(`const ${n} = await load(); ${drops}`));
            expect(d, drops).toHaveLength(1);
            expect(d[0]?.message, drops).toBe(MSG);
          }
        }),
        { seed: SEED, numRuns: 12 },
      );
    },
    CHECK_CASE_BOUND,
  );

  test(
    "a fix check offers for an E1453 at a failure nothing reads, if any, compiles and holds no E1453",
    () => {
      for (const [body] of NOT_READ) {
        const src = wrap(body);
        const beforeDiags = run(src);
        const d = of(beforeDiags, "E1453");
        const fix = d[0]?.fix;
        if (fix === undefined) continue;
        const patched = applyFix([manifest(), file(PATH, src)], fix);
        const after = check(patched, {}).diagnostics;
        expect(of(after, "E1453"), body).toEqual([]);
        const had = new Set(of(beforeDiags, "E1751").map((x) => x.message));
        expect(
          of(after, "E1751").filter((x) => !had.has(x.message)),
          body,
        ).toEqual([]);
      }
    },
    CHECK_CASE_BOUND,
  );
});
