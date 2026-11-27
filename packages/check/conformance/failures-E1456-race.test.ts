// Spec: k.floating, clause "`await Promise.race([save(), later()])` is one E1456 at each of `save()` and `later()` (both `() => Promise<void>`), message `the losers of a race are dropped`; with both operands `Promise<Result<…>>`, or each operand a binding awaited again later, none."
// Seed 1337 (the property below). The type pass is on. Fixtures are source text in `modules/m/a.server.ts`; `save` and `later` are `() => Promise<void>`.
// ASSUMPTION (spec silent on the position): "at each of `save()` and `later()`" is the line and column of that call's first character; no fix is offered for a race loser ("none for ... a race").
import fc from "fast-check";
import { describe, expect, test } from "vitest";
import { CHECK_CASE_BOUND } from "./check-time.ts";
import { HEAD, PATH, SEED, at, diagsOf, file, inAsync, manifest, of } from "./failures-support.ts";

const RACE = "the losers of a race are dropped";
const e1456 = (source: string) => of(diagsOf([manifest(), file(PATH, source)]), "E1456");

describe("k.failures Floating promises, rule 5: an element of `Promise.race`'s argument that can reject and nothing else reads", () => {
  test(
    "`await Promise.race([save(), later()])` is one E1456 at each of `save()` and `later()`, message `the losers of a race are dropped`",
    () => {
      const src = inAsync("await Promise.race([save(), later()])");
      const d = e1456(src).filter((x) => x.message === RACE);
      expect(d).toHaveLength(2);
      const stmt = "await Promise.race([save(), later()])";
      const row = at(src, stmt);
      expect(d.map((x) => ({ line: x.line, col: x.col }))).toEqual([
        { line: row.line, col: row.col + stmt.indexOf("save()") },
        { line: row.line, col: row.col + stmt.indexOf("later()") },
      ]);
      for (const x of d) expect(x.fix).toBeUndefined();
    },
    CHECK_CASE_BOUND,
  );

  test(
    "with both operands `Promise<Result<…>>`, or each operand a binding awaited again later, none",
    () => {
      const results = `${HEAD}declare const a: () => Promise<Result<number, KeelError>>\ndeclare const b: () => Promise<Result<number, KeelError>>\nexport async function f() {\n  await Promise.race([a(), b()])\n}\n`;
      expect(e1456(results), "results").toEqual([]);
      const rebound = "const p = save()\n  const q = later()\n  await Promise.race([p, q])\n  await p\n  await q";
      expect(e1456(inAsync(rebound)), "awaited again").toEqual([]);
    },
    CHECK_CASE_BOUND,
  );

  test(
    "for any generated number of operands that can reject, a race is one E1456 per operand, and awaiting every operand again afterwards makes it none",
    () => {
      fc.assert(
        fc.property(fc.integer({ min: 2, max: 5 }), (n) => {
          const calls = Array.from({ length: n }, (_, i) => (i % 2 === 0 ? "save()" : "later()"));
          const bare = e1456(inAsync(`await Promise.race([${calls.join(", ")}])`)).filter((x) => x.message === RACE);
          expect(bare, String(n)).toHaveLength(n);
          const names = calls.map((_, i) => `p${String(i)}`);
          const bound = `${calls.map((c, i) => `const ${names[i] ?? "p"} = ${c}`).join("\n  ")}\n  await Promise.race([${names.join(", ")}])\n  ${names.map((p) => `await ${p}`).join("\n  ")}`;
          expect(e1456(inAsync(bound)), `${String(n)} rebound`).toEqual([]);
        }),
        { seed: SEED, numRuns: 8 },
      );
    },
    CHECK_CASE_BOUND,
  );
});
