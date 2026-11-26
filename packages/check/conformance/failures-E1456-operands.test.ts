// Spec: k.failures, clause "`!save()` and `typeof save()` as statements, and `let p: unknown = save()` with `p` never read, are one E1456 each."
// Seed 1337 (the property below). The type pass is on. Fixtures are source text in `modules/m/a.server.ts`; `save` is declared as the clause types it.
// ASSUMPTION (spec silent): `use(!save())` and `use(typeof save())` are read from Floating promises rule 1, "the operand of `!`, `typeof` and `void` anywhere", and are one E1456 each.
import fc from "fast-check";
import { describe, expect, test } from "vitest";
import { CHECK_CASE_BOUND } from "./check-time.ts";
import { MSG, PATH, SEED, diagsOf, file, inAsync, manifest, of } from "./failures-support.ts";

const e1456 = (source: string) => of(diagsOf([manifest(), file(PATH, source)]), "E1456");

describe("k.failures Floating promises: the operands of `!` and `typeof`, and a declared `unknown`", () => {
  test(
    "`!save()` and `typeof save()` as statements are one E1456 each, message `promise not awaited, returned or passed on`",
    () => {
      for (const stmt of ["!save()", "typeof save()"]) {
        const d = e1456(inAsync(stmt));
        expect(d, stmt).toHaveLength(1);
        expect(d[0]?.message, stmt).toBe(MSG);
      }
    },
    CHECK_CASE_BOUND,
  );

  test(
    "`let p: unknown = save()` with `p` never read is one E1456, whatever the binding's declared type says",
    () => {
      const d = e1456(inAsync("let p: unknown = save()"));
      expect(d).toHaveLength(1);
      expect(d[0]?.message).toBe(MSG);
    },
    CHECK_CASE_BOUND,
  );

  test(
    "for any generated declared type of a binding initialised with `save()`, never read is one E1456 and read is none",
    () => {
      fc.assert(
        fc.property(fc.constantFrom("unknown", "Promise<void>", "object", "{} | undefined"), (t) => {
          expect(e1456(inAsync(`let p: ${t} = save()`)), t).toHaveLength(1);
          expect(e1456(inAsync(`let p: ${t} = save()\n  use(p)`)), `${t} read`).toEqual([]);
        }),
        { seed: SEED, numRuns: 4 },
      );
    },
    CHECK_CASE_BOUND,
  );

  test(
    "the operand of `!` and of `typeof` inside a call's argument is one E1456 each, and `await save()` under `!` is none",
    () => {
      for (const stmt of ["use(!save())", "use(typeof save())"]) expect(e1456(inAsync(stmt)), stmt).toHaveLength(1);
      expect(e1456(inAsync("use(!(await save()))")), "awaited").toEqual([]);
    },
    CHECK_CASE_BOUND,
  );
});
