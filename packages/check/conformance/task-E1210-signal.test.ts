// Spec: k.task, clause "`task(ctx, async () => { await use() })` and `task(ctx, async (_s) => { await use() })` in `modules/m/Page.tsx` are one E1210 each at the function; `task(ctx, async (signal) => { await ctx.clock.after(1, signal) })` and `task(ctx, async () => { n.set(1) })` are none."
// Seed 1337 (the properties below). The type pass is on. Fixtures are source text in `modules/m/Page.tsx` of an in-memory project, with `ctx`, `use` and `n` declared.
// ASSUMPTION (spec silent on the position): "at the function" is the line and column of the function's first character (`async`).
// ASSUMPTION (spec silent): "does not read" is k.failures Reading, so `void signal` and an `_`-named parameter are not reads; a body with no `await` is not judged.
// E1210's entry in the by-code fixtures and its no-fix partition entry are asserted in fixture-per-code.test.ts and fix-diffs.test.ts over fixtures-by-code.ts.
import { check } from "@keel/check";
import fc from "fast-check";
import { describe, expect, test } from "vitest";
import { CHECK_CASE_BOUND } from "./check-time.ts";
import { type Files, manifestFile } from "./module-support.ts";
import { SEED } from "./support.ts";

const MSG = "task work awaits without its signal: pass signal to what it awaits";
const HEAD =
  "import { task } from '@keel/reactive'\nimport type { Ctx } from '@keel/ctx'\ndeclare const ctx: Ctx\ndeclare const use: (s?: AbortSignal) => Promise<void>\ndeclare const n: { set: (v: number) => void }\n";
const page = (work: string): string =>
  `${HEAD}export default function Page() {\n  task(ctx, ${work})\n  return null\n}\n`;
const files = (source: string): Files => [manifestFile({ id: "m" }), { path: "modules/m/Page.tsx", source }];
const e1210 = (source: string) => check(files(source), {}).diagnostics.filter((d) => d.code === "E1210");
const at = (source: string, needle: string): { line: number; col: number } => {
  const lines = source.split("\n");
  const line = lines.findIndex((l) => l.includes(needle));
  return { line: line + 1, col: (lines[line] ?? "").indexOf(needle) + 1 };
};

describe("k.task Stopping: task work that awaits must read its signal", () => {
  for (const work of ["async () => { await use() }", "async (_s) => { await use() }"]) {
    test(
      `\`task(ctx, ${work})\` in \`modules/m/Page.tsx\` is one E1210 at the function, message \`${MSG}\``,
      () => {
        const src = page(work);
        const d = e1210(src);
        expect(d).toHaveLength(1);
        expect(d[0]?.path).toBe("modules/m/Page.tsx");
        expect(d[0]?.message).toBe(MSG);
        expect({ line: d[0]?.line, col: d[0]?.col }).toEqual(at(src, "async"));
      },
      CHECK_CASE_BOUND,
    );
  }

  test(
    "`task(ctx, async (signal) => { await ctx.clock.after(1, signal) })` and `task(ctx, async () => { n.set(1) })` are none",
    () => {
      expect(e1210(page("async (signal) => { await ctx.clock.after(1, signal) }"))).toEqual([]);
      expect(e1210(page("async () => { n.set(1) }"))).toEqual([]);
    },
    CHECK_CASE_BOUND,
  );

  test(
    "for any generated parameter name, work that awaits is one E1210 when the parameter is absent, `_`-named or used only in a discarded expression, and none when it is read",
    () => {
      const name = fc
        .stringMatching(/^[a-z]{3,8}$/)
        .filter((v) => !["async", "await", "void", "use", "ctx", "task", "const", "return"].includes(v));
      fc.assert(
        fc.property(name, (p) => {
          expect(e1210(page("async () => { await use() }")), "absent").toHaveLength(1);
          expect(e1210(page(`async (_${p}) => { await use() }`)), "underscore").toHaveLength(1);
          expect(e1210(page(`async (${p}) => { void ${p}; await use() }`)), "discarded").toHaveLength(1);
          expect(e1210(page(`async (${p}) => { await use(${p}) }`)), "read").toEqual([]);
          expect(e1210(page(`async (${p}) => { await ctx.clock.after(1, ${p}) }`)), "read by callee argument").toEqual(
            [],
          );
          expect(e1210(page(`async (${p}) => { void ${p}; n.set(1) }`)), "no await").toEqual([]);
        }),
        { seed: SEED, numRuns: 15 },
      );
    },
    CHECK_CASE_BOUND,
  );
});
