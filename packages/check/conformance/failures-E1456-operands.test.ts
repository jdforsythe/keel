// Spec: k.floating, clause "`!save()` and `typeof save()` as statements, and `let p: unknown = save()` with `p` never read, are one E1456 each."
// Seed 1337 (the property below). The type pass is on. Fixtures are source text in `modules/m/a.server.ts`; `save` is declared as the clause types it.
// ASSUMPTION (spec silent): `use(!save())` and `use(typeof save())` are read from Floating promises rule 6, "a call whose type is or includes a promise ... used as the operand of `!` or `typeof`", and are one E1456 each with its message.
import fc from "fast-check";
import { describe, expect, test } from "vitest";
import { CHECK_CASE_BOUND } from "./check-time.ts";
import { MSG, PATH, SEED, diagsOf, file, inAsync, manifest, of } from "./failures-support.ts";

const TESTED = "promise tested, not awaited: const p = f(); if (p) await p";
const e1456 = (source: string) => of(diagsOf([manifest(), file(PATH, source)]), "E1456");

describe("k.failures Floating promises: the operands of `!` and `typeof`, and a declared `unknown`", () => {
  test(
    "`!save()` and `typeof save()` as statements are one E1456 each, message `promise tested, not awaited: const p = f(); if (p) await p`",
    () => {
      for (const stmt of ["!save()", "typeof save()"]) {
        const d = e1456(inAsync(stmt));
        expect(d, stmt).toHaveLength(1);
        expect(d[0]?.message, stmt).toBe(TESTED);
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
    "for any generated declared type of a binding initialised with `save()`, never read is one E1456, and a binding declared `Promise<void>` that is awaited is none",
    () => {
      fc.assert(
        fc.property(fc.constantFrom("unknown", "Promise<void>", "object", "{} | undefined"), (t) => {
          expect(e1456(inAsync(`let p: ${t} = save()`)), t).toHaveLength(1);
          if (t === "Promise<void>")
            expect(e1456(inAsync(`let p: ${t} = save()\n  await p`)), `${t} awaited`).toEqual([]);
        }),
        { seed: SEED, numRuns: 4 },
      );
    },
    CHECK_CASE_BOUND,
  );

  test(
    "the operand of `!` and of `typeof` inside a call's argument is one E1456 each, and `await save()` under `!` is none",
    () => {
      for (const stmt of ["use(!save())", "use(typeof save())"]) {
        const d = e1456(inAsync(stmt));
        expect(d, stmt).toHaveLength(1);
        expect(d[0]?.message, stmt).toBe(TESTED);
      }
      expect(e1456(inAsync("use(!(await save()))")), "awaited").toEqual([]);
    },
    CHECK_CASE_BOUND,
  );
});
