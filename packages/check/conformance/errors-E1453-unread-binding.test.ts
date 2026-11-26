// k.errors, Rules "E1453 a `Result` or `Promise<Result>` discarded as an expression statement or bound to a name nothing reads (as Floating promises 2)"
// Spec: k.errors, clause "`const p = save()` with `p` never read is one E1456 at `p`, and `const r = load()` one E1453 at `r`; with `await p` later, or `export const p = save()`, none."
// k.errors, Floating promises 2 "a `const`, `let` or `var` binding, not exported, whose initializer is a promise or promise array and whose name nothing in its scope reads (a write is no read; each destructured name alone), at the name, that message;"
// Spec: k.errors, clause "In `modules/m/a.server.ts`, with `save` typed `() => Promise<void>` and `load` `() => Promise<Result<number, KeelError>>`, inside `async function f()`: `save()`, `(save())`, `void save()`, `x && save()` (`x` a `boolean` parameter) and `void load()` are one E1456 each, message `promise not awaited, returned or passed on`, whose fix makes the statement `await save()` (`await load()` for the last); `load()` is one E1453 and no E1456; `await save()`, `return save()`, a binding that is read (`const p = save(); use(p)`), `use(save())` and `save().then(g, h)` are none; `save().then(g)` is one E1456 at `save`."
// Seed 1337 (the properties). The type pass is on. Fixtures are source text in `modules/m/a.server.ts` of an in-memory project, with `save` and `load` declared as the clauses type them.
// ASSUMPTION (spec silent): "at `p`" is the line and column of the name in its declaration; "none" is no E1456 and no E1453; the E1456 message is `promise not awaited, returned or passed on`.
// ASSUMPTION (spec silent): a read is any use of the name that is not an assignment target, e.g. `use(p)`. `void p` reads `p`, so the binding is not reported, but the statement `void p` is itself a promise floating (Floating promises 1) and is one E1456.
import { check } from "@keel/check";
import fc from "fast-check";
import { describe, expect, test } from "vitest";
import { CHECK_CASE_BOUND } from "./check-time.ts";
import { type Files, manifestFile } from "./module-support.ts";
import { SEED } from "./support.ts";

const PATH = "modules/m/a.server.ts";
const MSG = "promise not awaited, returned or passed on";
const HEAD = `import type { KeelError, Result } from '@keel/schema'
declare const save: () => Promise<void>
declare const load: () => Result<number, KeelError>
declare const use: (p: unknown) => void
`;
const files = (source: string): Files => [manifestFile({ id: "m" }), { path: PATH, source }];
const diags = (source: string) => check(files(source), {}).diagnostics;
const of = <T extends { code: string }>(ds: readonly T[], code: string): T[] => ds.filter((d) => d.code === code);
const inAsync = (body: string): string => `${HEAD}export async function f() {\n  ${body}\n}\n`;
const at = (source: string, needle: string): { line: number; col: number } => {
  const lines = source.split("\n");
  const line = lines.findIndex((l, n) => n >= HEAD.split("\n").length - 1 && l.includes(needle));
  return { line: line + 1, col: (lines[line] ?? "").indexOf(needle) + 1 };
};
const bothNone = (source: string): void => {
  const ds = diags(source);
  expect(of(ds, "E1456"), source).toEqual([]);
  expect(of(ds, "E1453"), source).toEqual([]);
};

describe("k.errors Floating promises 2 and E1453: a stored promise or Result nothing reads", () => {
  test(
    "`const p = save()` with `p` never read is one E1456 at `p`, message `promise not awaited, returned or passed on`",
    () => {
      const src = inAsync("const p = save()");
      const d = of(diags(src), "E1456");
      expect(d).toHaveLength(1);
      expect(d[0]?.message).toBe(MSG);
      expect({ line: d[0]?.line, col: d[0]?.col }).toEqual(at(src, "p = save()"));
    },
    CHECK_CASE_BOUND,
  );

  test(
    "`const r = load()` with `r` never read is one E1453 at `r` and no E1456",
    () => {
      const src = inAsync("const r = load()");
      const ds = diags(src);
      const d = of(ds, "E1453");
      expect(d).toHaveLength(1);
      expect({ line: d[0]?.line, col: d[0]?.col }).toEqual(at(src, "r = load()"));
      expect(of(ds, "E1456")).toEqual([]);
    },
    CHECK_CASE_BOUND,
  );

  test(
    "with `await p` later or `use(p)`, the binding is read and there is none",
    () => {
      for (const body of [
        "const p = save(); await p",
        "const p = save(); use(p)",
        "const r = load(); use(r)",
        "const r = load(); if (r.ok) use(r.value)",
      ]) {
        bothNone(inAsync(body));
      }
    },
    CHECK_CASE_BOUND,
  );

  test(
    "with `void p` later, the binding is read, but `void p` is a floating statement and one E1456",
    () => {
      const ds = diags(inAsync("const p = save(); void p"));
      expect(of(ds, "E1456")).toHaveLength(1);
      expect(of(ds, "E1453")).toEqual([]);
    },
    CHECK_CASE_BOUND,
  );

  test(
    "`export const p = save()` and `export const r = load()` are none",
    () => {
      bothNone(`${HEAD}export const p = save()\nexport const r = load()\n`);
    },
    CHECK_CASE_BOUND,
  );

  test(
    "for any generated name and declaration keyword, an unread promise binding is one E1456 at its name and an unread `Result` binding one E1453, and a read of the name clears each",
    () => {
      const name = fc
        .stringMatching(/^[a-z]{3,8}$/)
        .filter((n) => !["use", "save", "load", "void", "await", "const", "var", "let", "async", "type"].includes(n));
      fc.assert(
        fc.property(name, fc.constantFrom("const", "let", "var"), (n, kw) => {
          const p = inAsync(`${kw} ${n} = save()`);
          const dp = of(diags(p), "E1456");
          expect(dp, p).toHaveLength(1);
          expect({ line: dp[0]?.line, col: dp[0]?.col }).toEqual(at(p, `${n} = save()`));
          const r = inAsync(`${kw} ${n} = load()`);
          expect(of(diags(r), "E1453"), r).toHaveLength(1);
          bothNone(inAsync(`${kw} ${n} = save(); use(${n})`));
          bothNone(inAsync(`${kw} ${n} = load(); use(${n})`));
        }),
        { seed: SEED, numRuns: 12 },
      );
    },
    CHECK_CASE_BOUND,
  );

  test(
    "a write is no read: `let p = save(); p = save(); use(1)` leaves `p` unread and is reported at `p`",
    () => {
      const src = inAsync("let p = save(); p = save(); use(1)");
      const d = of(diags(src), "E1456").filter((x) => x.col === at(src, "p = save()").col);
      expect(d).toHaveLength(1);
    },
    CHECK_CASE_BOUND,
  );

  test(
    "a promise array stored and never read is one E1456 at its name",
    () => {
      const src = inAsync("const ps = [save(), save()]");
      const d = of(diags(src), "E1456").filter(
        (x) => x.line === at(src, "ps = ").line && x.col === at(src, "ps = ").col,
      );
      expect(d).toHaveLength(1);
    },
    CHECK_CASE_BOUND,
  );

  test(
    "each destructured name stands alone: `const [a, b] = [save(), save()]` with only `a` read is one E1456, at `b`",
    () => {
      const src = inAsync("const [a, b] = [save(), save()]; use(a)");
      const d = of(diags(src), "E1456");
      expect(d).toHaveLength(1);
      expect(d[0]?.col).toBe(at(src, "b]").col);
      bothNone(inAsync("const [a, b] = [save(), save()]; use(a); use(b)"));
    },
    CHECK_CASE_BOUND,
  );
});
