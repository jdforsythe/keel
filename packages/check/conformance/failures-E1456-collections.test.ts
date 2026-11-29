// Spec: k.floating, clause "In `async function f()`: `({ a: save() })`, `[save()]` and `Object.assign(o, { a: save() })` (`o` a local `const` typed `{ a?: Promise<void> }`) as statements are one E1456 each; `const ps: Promise<void>[] = []` with `ps.push(save())` and `await Promise.all(ps)` is none."
// Seed 1337 (the property below). The type pass is on. Fixtures are source text in `modules/m/a.server.ts`; `save` is declared as the clause types it.
// A store read through `.length`, `.size` or a parameter typed `unknown` is k.stored's case (stored-E1456-stores.test.ts), reported at the declared name.
// ASSUMPTION (spec silent on the position): the count of E1456 is asserted for the three statements; `Object.assign(o, { a: save() })` is a call whose result keeps the promise (k.floating 1), so it is asserted on the statement's line.
import fc from "fast-check";
import { describe, expect, test } from "vitest";
import { CHECK_CASE_BOUND } from "./check-time.ts";
import { HEAD, PATH, SEED, at, diagsOf, file, manifest, of } from "./failures-support.ts";

const e1456 = (source: string) => of(diagsOf([manifest(), file(PATH, source)]), "E1456");
/** The collection's declaration, a store, and the read that awaits what the collection holds. */
const FORMS: readonly (readonly [string, string, string])[] = [
  ["const ps: Promise<void>[] = []", "ps.push(save())", "await Promise.all(ps)"],
  ["const m = new Map<string, Promise<void>>()", "m.set('a', save())", "await Promise.all(m.values())"],
  ["const s = new Set<Promise<void>>()", "s.add(save())", "await Promise.all(s)"],
];
const inF = (stmts: string): string => `${HEAD}export async function f() {\n  ${stmts}\n}\n`;

describe("k.floating 1 and 2: a promise in a literal or a call as a statement, and a promise stored in a collection that is awaited", () => {
  test(
    "`({ a: save() })`, `[save()]` and `Object.assign(o, { a: save() })` (`o` a local `const` typed `{ a?: Promise<void> }`) as statements are one E1456 each",
    () => {
      for (const stmt of ["({ a: save() })", "[save()]"]) {
        expect(e1456(inF(stmt)), stmt).toHaveLength(1);
      }
      const assigned = inF("const o: { a?: Promise<void> } = {}\n  Object.assign(o, { a: save() })");
      const d = e1456(assigned);
      expect(d, "Object.assign").toHaveLength(1);
      expect(d[0]?.line).toBe(at(assigned, "Object.assign(o").line);
    },
    CHECK_CASE_BOUND,
  );

  test(
    "`const ps: Promise<void>[] = []` with `ps.push(save())` and `await Promise.all(ps)` is none",
    () => {
      expect(e1456(inF("const ps: Promise<void>[] = []\n  ps.push(save())\n  await Promise.all(ps)"))).toEqual([]);
    },
    CHECK_CASE_BOUND,
  );

  test(
    "for any generated number of promises given to a collection, awaiting what the collection holds afterwards makes every one none, and a collection nothing reads leaves at least one E1456",
    () => {
      fc.assert(
        fc.property(fc.integer({ min: 1, max: 4 }), fc.constantFrom(...FORMS), (count, [decl, stmt, read]) => {
          const stmts = [decl, ...Array.from({ length: count }, () => stmt)].join("\n  ");
          const kept = e1456(inF(`${stmts}\n  ${read}`));
          expect(kept, stmt).toEqual([]);
          const dropped = e1456(inF(stmts));
          expect(dropped.length, stmt).toBeGreaterThanOrEqual(1);
        }),
        { seed: SEED, numRuns: 12 },
      );
    },
    CHECK_CASE_BOUND,
  );
});
