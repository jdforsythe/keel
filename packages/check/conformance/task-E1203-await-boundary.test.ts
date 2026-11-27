// Spec: k.task, clause "`task(ctx, async (signal) => { await use(); task(ctx, w) })` in `modules/m/Page.tsx` is one E1203 at check at the inner `task`, message as Owners; run, the inner call throws E1203 with that message; `const o = owner()` before the `await` and `o.run(() => task(ctx, w))` after it is none and runs `w` owned by the outer task's scope."
// k.task, Owners "... and at check, at a `task` call that follows an `await` in the same function (an `await` in a function nested in it does not count) and not inside a `run` callback, as for every primitive (k.reactive Rules), with that message."
// Seed 1337 (the property below). The type pass is on. Fixtures are source text in `modules/m/Page.tsx`, with `ctx`, `use` and `w` declared. Only the check half of the clause is asserted here; its run half is asserted in packages/reactive/conformance/task-owner-after-await.test.ts.
// ASSUMPTION (spec silent on the position): "at the inner `task`" is the line and column of the inner `task(` call.
import { check } from "@keel/check";
import fc from "fast-check";
import { describe, expect, test } from "vitest";
import { CHECK_CASE_BOUND } from "./check-time.ts";
import { type Files, manifestFile } from "./module-support.ts";
import { SEED } from "./support.ts";

const MSG =
  "task outside a scope: capture const o = owner() before the first await and call o.run(() => task(ctx, work))";
const HEAD =
  "import { owner, task } from '@keel/reactive'\nimport type { Ctx } from '@keel/ctx'\ndeclare const ctx: Ctx\ndeclare const use: () => Promise<void>\ndeclare const w: () => Promise<void>\n";
const files = (source: string): Files => [manifestFile({ id: "m" }), { path: "modules/m/Page.tsx", source }];
const e1203 = (body: string) => check(files(`${HEAD}${body}`), {}).diagnostics.filter((d) => d.code === "E1203");
const at = (source: string, needle: string, nth = 1): { line: number; col: number } => {
  const lines = source.split("\n");
  let seen = 0;
  for (const [i, l] of lines.entries()) {
    let from = 0;
    for (;;) {
      const col = l.indexOf(needle, from);
      if (col < 0) break;
      seen++;
      if (seen === nth) return { line: i + 1, col: col + 1 };
      from = col + 1;
    }
  }
  return { line: 0, col: 0 };
};

describe("k.task Owners: `task` after an `await` is E1203 at check", () => {
  test(
    "`task(ctx, async (signal) => { await use(); task(ctx, w) })` in `modules/m/Page.tsx` is one E1203 at check at the inner `task`, message as Owners",
    () => {
      const body =
        "export default function Page() {\n  task(ctx, async (signal) => { await use(); task(ctx, w) })\n  return null\n}\n";
      const d = e1203(body);
      expect(d).toHaveLength(1);
      expect(d[0]?.message).toBe(MSG);
      expect({ line: d[0]?.line, col: d[0]?.col }).toEqual(at(`${HEAD}${body}`, "task(ctx, w)"));
    },
    CHECK_CASE_BOUND,
  );

  test(
    "`const o = owner()` before the `await` and `o.run(() => task(ctx, w))` after it is none",
    () => {
      const body =
        "export default function Page() {\n  task(ctx, async (signal) => { const o = owner(); await use(); o.run(() => task(ctx, w)) })\n  return null\n}\n";
      expect(e1203(body)).toEqual([]);
    },
    CHECK_CASE_BOUND,
  );

  test(
    "an `await` in a function nested in the one that calls `task` does not count: a `task` call after a nested function's `await` is none",
    () => {
      const bodies = [
        "export default function Page() {\n  const load = async () => { await use() }\n  task(ctx, w)\n  return load\n}\n",
        "export default async function Page() {\n  async function inner() { await use() }\n  task(ctx, w)\n  return inner\n}\n",
        "export default function Page() {\n  const later = async () => { await use() }\n  task(ctx, async () => { await use() })\n  void later\n  return null\n}\n",
        "export default async function Page() {\n  const g = async () => { await use() }\n  g\n  task(ctx, w)\n  return null\n}\n",
      ];
      for (const body of bodies) expect(e1203(body), body).toEqual([]);
    },
    CHECK_CASE_BOUND,
  );

  test(
    "a `task` call after an `await` of the same function is one E1203 even with a nested function's `await` beside it, and one inside that nested function after its own `await` is one",
    () => {
      const sameFunction =
        "export default async function Page() {\n  const g = async () => { await use() }\n  await g()\n  task(ctx, w)\n  return null\n}\n";
      const inNested =
        "export default function Page() {\n  const g = async () => { await use(); task(ctx, w) }\n  return g\n}\n";
      for (const body of [sameFunction, inNested]) {
        const d = e1203(body);
        expect(d, body).toHaveLength(1);
        expect(d[0]?.message).toBe(MSG);
        expect({ line: d[0]?.line, col: d[0]?.col }, body).toEqual(at(`${HEAD}${body}`, "task(ctx, w)"));
      }
    },
    CHECK_CASE_BOUND,
  );

  test(
    "for any generated count of nested functions holding an `await` before a `task`, the `task` is none, and one `await` of its own function before it makes it one E1203",
    () => {
      fc.assert(
        fc.property(fc.integer({ min: 0, max: 4 }), fc.boolean(), (nested, ownAwait) => {
          const fns = Array.from(
            { length: nested },
            (_, i) => `  const g${String(i)} = async () => { await use() }\n  void g${String(i)}\n`,
          ).join("");
          const body = `export default async function Page() {\n${fns}${ownAwait ? "  await use()\n" : ""}  task(ctx, w)\n  return null\n}\n`;
          expect(e1203(body).length, body).toBe(ownAwait ? 1 : 0);
        }),
        { seed: SEED, numRuns: 20 },
      );
    },
    CHECK_CASE_BOUND,
  );
});
