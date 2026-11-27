// Spec: k.failures, clause "In an `async` function of inferred return type, `try { await save() } catch {}` is one E1452 whose fix leaves `await save()` and no `attempt`; `try { await save() } catch (e) { undo(); throw e }` is one E1452 whose fix holds `const e = attempted.error` and `return attempted`; the same statement in a function declared `Promise<void>` is one E1452 with no fix."
// Spec: k.failures, clause "The fix of every E1451 and E1452 fixture that has one gives a file that compiles and holds no E1453."
// Seed 1337 (the property below). The type pass is on. Fix chains: the fix check offers is applied with `git apply` to its in-memory project, the result is checked again, and "compiles" is no E1751 (a TS type error with no Keel rule code) the fix added: the spec's own fixture text `Result<number, KeelError>` is TS2314 in this repository (`KeelError` takes two type arguments), so E1751 messages present before the fix are not counted.
// ASSUMPTION (spec silent): "whose fix leaves `await save()` and no `attempt`" is the patched statement text holding `await save()` and neither `attempt` nor `try`; "holds `const e = attempted.error`" is that text in the patched source.
// ASSUMPTION (spec silent): "every E1451 and E1452 fixture" is the by-code fixtures (fixtures-by-code.ts) and the cases of this file; E1451 and E1452 fixtures with no fix are skipped.
import { check } from "@keel/check";
import fc from "fast-check";
import { describe, expect, test } from "vitest";
import { applyFix } from "./E1258-support.ts";
import { CHECK_CASE_BOUND } from "./check-time.ts";
import { CODE_FIXTURES } from "./fixtures-by-code.ts";
import { HEAD, PATH, SEED, file, manifest, of } from "./failures-support.ts";

const HEAD2 = `${HEAD}declare const undo: () => void\n`;
const withBody = (signature: string, body: string): string => `${HEAD2}export ${signature} {\n  ${body}\n}\n`;
const files = (source: string) => [manifest(), file(PATH, source)];
const run = (source: string) => check(files(source), {}).diagnostics;

/** The type errors (E1751) `after` holds that `before` did not: "compiles" is no type error the fix added (the fixtures' `KeelError` and file-name findings are in both). */
const added = (
  before: readonly { code: string; message: string }[],
  after: readonly { code: string; message: string }[],
) => {
  const had = new Set(of(before, "E1751").map((d) => d.message));
  return of(after, "E1751").filter((d) => !had.has(d.message));
};

/** Applies the one E1452 fix of `source` and returns the patched source and the diagnostics of re-checking it. */
function chain(source: string) {
  const before = run(source);
  const d = of(before, "E1452");
  expect(d).toHaveLength(1);
  const fix = d[0]?.fix;
  if (fix === undefined) return { fix: undefined, patched: source, before, after: [] };
  const patched = applyFix(files(source), fix).find((f) => f.path === PATH)?.source ?? "";
  return { fix, patched, before, after: check(files(patched), {}).diagnostics };
}

describe("k.failures Fixes: E1452 at a `try`/`catch`", () => {
  test(
    "In an `async` function of inferred return type, `try { await save() } catch {}` is one E1452 whose fix leaves `await save()` and no `attempt`",
    () => {
      const r = chain(withBody("async function f()", "try { await save() } catch {}"));
      expect(typeof r.fix).toBe("string");
      expect(r.patched).toContain("await save()");
      expect(r.patched).not.toContain("attempt");
      expect(r.patched).not.toContain("try");
      expect(r.patched).not.toContain("catch");
      expect(of(r.after, "E1452")).toEqual([]);
      expect(of(r.after, "E1453")).toEqual([]);
      expect(added(r.before, r.after)).toEqual([]);
    },
    CHECK_CASE_BOUND,
  );

  test(
    "`try { await save() } catch (e) { undo(); throw e }` is one E1452 whose fix holds `const e = attempted.error` and `return attempted`",
    () => {
      const r = chain(withBody("async function f()", "try { await save() } catch (e) { undo(); throw e }"));
      expect(typeof r.fix).toBe("string");
      expect(r.patched).toContain("const e = attempted.error");
      expect(r.patched).toContain("return attempted");
      expect(of(r.after, "E1452")).toEqual([]);
      expect(of(r.after, "E1453")).toEqual([]);
      expect(added(r.before, r.after)).toEqual([]);
    },
    CHECK_CASE_BOUND,
  );

  test(
    "the same statement in a function declared `Promise<void>` is one E1452 with no fix",
    () => {
      const d = of(
        run(withBody("async function f(): Promise<void>", "try { await save() } catch (e) { undo(); throw e }")),
        "E1452",
      );
      expect(d).toHaveLength(1);
      expect(d[0]?.fix).toBeUndefined();
    },
    CHECK_CASE_BOUND,
  );

  test(
    "for any generated statements kept in the `try` and any clause that does not read its binding (none, `_`-named, or unread), the fix removes the `try` and the clause and keeps the statements, with no `attempt`",
    () => {
      const stmt = fc.constantFrom("await save()", "use(1)", "await save(); use(2)");
      const clause = fc.constantFrom("catch {}", "catch (_e) {}", "catch (e) { undo() }", "catch (e) { void e }");
      fc.assert(
        fc.property(stmt, clause, (s, c) => {
          const r = chain(withBody("async function f()", `try { ${s} } ${c}`));
          expect(typeof r.fix, c).toBe("string");
          expect(r.patched, c).not.toContain("attempt");
          expect(r.patched, c).not.toContain("try");
          for (const part of s.split("; ")) expect(r.patched, c).toContain(part);
          expect(of(r.after, "E1452"), c).toEqual([]);
          expect(of(r.after, "E1453"), c).toEqual([]);
        }),
        { seed: SEED, numRuns: 10 },
      );
    },
    CHECK_CASE_BOUND,
  );

  test(
    "with a `finally`, the fix of a clause that does not read its binding removes the clause alone",
    () => {
      const r = chain(withBody("async function f()", "try { await save() } catch {} finally { undo() }"));
      expect(typeof r.fix).toBe("string");
      expect(r.patched).toContain("finally");
      expect(r.patched).toContain("await save()");
      expect(r.patched).not.toContain("catch");
      expect(of(r.after, "E1452")).toEqual([]);
    },
    CHECK_CASE_BOUND,
  );
});

describe("k.failures Fixes: every fix compiles and holds no E1453", () => {
  test(
    "The fix of every E1451 and E1452 fixture that has one gives a file that compiles and holds no E1453",
    () => {
      for (const code of ["E1451", "E1452"]) {
        const fx = CODE_FIXTURES[code];
        if (fx === undefined) throw new Error(`fixture: no ${code}`);
        const beforeAll = check(fx.bad, fx.badOpts ?? fx.opts).diagnostics;
        const d = of(beforeAll, code);
        for (const one of d) {
          if (one.fix === undefined) continue;
          const patched = applyFix(fx.bad, one.fix);
          const after = check(patched, fx.fixedOpts ?? fx.opts).diagnostics;
          expect(of(after, "E1453"), code).toEqual([]);
          expect(added(beforeAll, after), code).toEqual([]);
          expect(of(after, code), code).toEqual([]);
        }
      }
    },
    CHECK_CASE_BOUND,
  );

  test(
    "the fix of each E1451 and E1452 case of this file, any generated catch form among them, compiles and holds no E1453",
    () => {
      const forms = [
        "try { await save() } catch {}",
        "try { await save() } catch (e) { undo(); throw e }",
        "try { await save() } catch (_e) { use(1) }",
        "try { await save() } catch (e) { report(e) }",
      ];
      fc.assert(
        fc.property(fc.constantFrom(...forms), (form) => {
          const r = chain(withBody("async function f()", form));
          if (r.fix === undefined) return;
          expect(of(r.after, "E1453"), form).toEqual([]);
          expect(added(r.before, r.after), form).toEqual([]);
        }),
        { seed: SEED, numRuns: forms.length },
      );
    },
    CHECK_CASE_BOUND,
  );
});
