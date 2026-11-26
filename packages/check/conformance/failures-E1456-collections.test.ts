// Spec: k.failures, clause "In `async function f()` with `ps` a `Promise<void>[]`, `m` a `Map<string, Promise<void>>` and `s` a `Set<Promise<void>>`, each a local `const` never read after: `ps.push(save())`, `m.set('a', save())`, `s.add(save())` and `Object.assign(o, { a: save() })` (`o` a local never read after) are one E1456 each, at the collection's name; `({ a: save() })` and `[save()]` as statements are one E1456 each; with the collection later read by `await Promise.all(ps)`, none."
// Seed 1337 (the property below). The type pass is on. Fixtures are source text in `modules/m/a.server.ts`; `save` is declared as the clause types it.
// ASSUMPTION (spec silent): "at the collection's name" is the collection's name either where it is declared or where the call names it: the line and column asserted is one of those two.
// ASSUMPTION (spec silent): "later read" for `m`, `s` and `o` is `use(m)`, `use(s)`, `use(o)`; the clause names `await Promise.all(ps)` for `ps`.
import { describe, expect, test } from "vitest";
import fc from "fast-check";
import { CHECK_CASE_BOUND } from "./check-time.ts";
import { HEAD, MSG, PATH, SEED, at, diagsOf, file, manifest, of } from "./failures-support.ts";

const DECL =
  "  const ps: Promise<void>[] = []\n  const m = new Map<string, Promise<void>>()\n  const s = new Set<Promise<void>>()\n  const o = {}\n";
const body = (stmt: string, tail = ""): string => `${HEAD}export async function f() {\n${DECL}  ${stmt}\n${tail}}\n`;
const e1456 = (source: string) => of(diagsOf([manifest(), file(PATH, source)]), "E1456");
const FORMS: readonly (readonly [string, string, string])[] = [
  ["ps.push(save())", "ps", "await Promise.all(ps)"],
  ["m.set('a', save())", "m", "use(m)"],
  ["s.add(save())", "s", "use(s)"],
  ["Object.assign(o, { a: save() })", "o", "use(o)"],
];

describe("k.failures Floating promises, rule 2: a promise given to a collection nothing reads", () => {
  for (const [stmt, name] of FORMS) {
    test(
      `\`${stmt}\` with the collection \`${name}\` a local \`const\` never read after is one E1456 at the collection's name`,
      () => {
        const source = body(stmt);
        const d = e1456(source).filter((x) => x.message === MSG);
        expect(d).toHaveLength(1);
        const where = { line: d[0]?.line, col: d[0]?.col };
        const declared = at(source, `  const ${name}`);
        const called = at(source, `  ${stmt}`);
        const nameCol = stmt.startsWith(`${name}.`) ? 0 : stmt.indexOf(`(${name},`) + 1;
        expect([
          { line: declared.line, col: declared.col + 2 + "const ".length },
          { line: called.line, col: called.col + 2 + nameCol },
        ]).toContainEqual(where);
      },
      CHECK_CASE_BOUND,
    );
  }

  test(
    "`({ a: save() })` and `[save()]` as statements are one E1456 each",
    () => {
      for (const stmt of ["({ a: save() })", "[save()]"]) {
        expect(e1456(`${HEAD}export async function f() {\n  ${stmt}\n}\n`), stmt).toHaveLength(1);
      }
    },
    CHECK_CASE_BOUND,
  );

  test(
    "with the collection later read by `await Promise.all(ps)`, none",
    () => {
      expect(e1456(body("ps.push(save())", "  await Promise.all(ps)\n"))).toEqual([]);
    },
    CHECK_CASE_BOUND,
  );

  test(
    "for any generated number of promises given to a collection, one read of the collection afterwards makes every one none, and none read leaves one E1456 for the collection",
    () => {
      fc.assert(
        fc.property(fc.integer({ min: 1, max: 4 }), fc.constantFrom(...FORMS), (count, [stmt, , read]) => {
          const stmts = Array.from({ length: count }, () => stmt).join("\n  ");
          const kept = e1456(body(stmts, `  ${read}\n`));
          expect(kept, stmt).toEqual([]);
          const dropped = e1456(body(stmts));
          expect(dropped.length, stmt).toBeGreaterThanOrEqual(1);
        }),
        { seed: SEED, numRuns: 12 },
      );
    },
    CHECK_CASE_BOUND,
  );
});
