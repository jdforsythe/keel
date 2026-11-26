// k.reactive, Rules "`task` in server code is E1209 (Tasks)"
// Spec: k.reactive, clause "`task(ctx, work)` in `modules/m/load.server.ts`, in `node_modules/@acme/charts/src/a.server.ts` of an installed library, through `const t = task`, and in `modules/m/util.ts` imported only by `modules/m/load.server.ts` is one E1209 each at the call; in `modules/m/Page.tsx` it is none."
// k.reactive, Tasks "`keel check` reports E1209 at a `task` call (by symbol, through aliases and re-exports) in a server-only file (k.boundary), a library's among them, or in a file only server-only files import."
// Seed 1337 (the alias-chain property). The type pass is on: "by symbol" needs it.
// ASSUMPTION (spec silent on the files): `const t = task` is asserted in `modules/m/alias.server.ts`; "at the call" is the line and column of the callee name; a file a client file also imports is not "only server-only files import" and is none.
// ASSUMPTION (spec silent): a re-export `export { task as spawn } from '@keel/reactive'` is found by symbol at each call of `spawn` in a server-only file, and the re-export itself is no E1209.
import { check } from "@keel/check";
import fc from "fast-check";
import { describe, expect, test } from "vitest";
import { CHECK_CASE_BOUND } from "./check-time.ts";
import { type Files, manifestFile } from "./module-support.ts";
import { SEED } from "./support.ts";

const ROOT = "node_modules/@acme/charts";
const LEDGER = `${JSON.stringify({ version: 1, unsafe: 0, hostElements: 0, rungs: {}, mutation: {}, exports: [], clauses: [], a11y: [] })}\n`;
const HEAD = "import { task } from '@keel/reactive'\nimport type { Ctx } from '@keel/ctx'\ndeclare const ctx: Ctx\n";
const CALL = "task(ctx, async () => {})";
const file = (path: string, source: string): Files[number] => ({ path, source });
const lib: Files = [
  file(
    `${ROOT}/package.json`,
    JSON.stringify({ name: "@acme/charts", version: "1.0.0", type: "module", keel: "library" }),
  ),
  manifestFile({ id: "charts", deps: [], capabilities: [], exports: [] }, ROOT),
  file(`${ROOT}/.keel/ledger.json`, LEDGER),
];
const e1209 = (files: Files) => check(files, {}).diagnostics.filter((d) => d.code === "E1209");
const at = (source: string, needle: string): { line: number; col: number } => {
  const lines = source.split("\n");
  const line = lines.findIndex((l) => l.includes(needle));
  return { line: line + 1, col: (lines[line] ?? "").indexOf(needle) + 1 };
};
const project = (extra: Files): Files => [manifestFile({ id: "m", deps: ["@acme/charts"] }), ...lib, ...extra];

describe("k.reactive Tasks: `task` in server code is E1209", () => {
  test(
    "`task(ctx, work)` in `modules/m/load.server.ts` is one E1209 at the call",
    () => {
      const src = `${HEAD}export const go = () => ${CALL}\n`;
      const d = e1209(project([file("modules/m/load.server.ts", src)]));
      expect(d).toHaveLength(1);
      expect(d[0]?.path).toBe("modules/m/load.server.ts");
      expect({ line: d[0]?.line, col: d[0]?.col }).toEqual(at(src, "task(ctx"));
    },
    CHECK_CASE_BOUND,
  );

  test(
    "`task(ctx, work)` in `node_modules/@acme/charts/src/a.server.ts` of an installed library is one E1209 at the call",
    () => {
      const src = `${HEAD}export const go = () => ${CALL}\n`;
      const d = e1209(project([file(`${ROOT}/src/a.server.ts`, src)]));
      expect(d).toHaveLength(1);
      expect(d[0]?.path).toBe(`${ROOT}/src/a.server.ts`);
      expect({ line: d[0]?.line, col: d[0]?.col }).toEqual(at(src, "task(ctx"));
    },
    CHECK_CASE_BOUND,
  );

  test(
    "`task(ctx, work)` through `const t = task` in a server-only file is one E1209 at the call",
    () => {
      const src = `${HEAD}const t = task\nexport const go = () => t(ctx, async () => {})\n`;
      const d = e1209(project([file("modules/m/alias.server.ts", src)]));
      expect(d).toHaveLength(1);
      expect({ line: d[0]?.line, col: d[0]?.col }).toEqual(at(src, "t(ctx"));
    },
    CHECK_CASE_BOUND,
  );

  test(
    "for an alias chain of depth 1 to 4 to `task`, E1209 is reported exactly once, at the call",
    () => {
      fc.assert(
        fc.property(fc.integer({ min: 1, max: 4 }), (depth) => {
          const names = Array.from({ length: depth }, (_, i) => `t${String(i)}`);
          const chain = names.map((n, i) => `const ${n} = ${i === 0 ? "task" : (names[i - 1] ?? "task")}`).join("\n");
          const last = names[depth - 1] ?? "task";
          const src = `${HEAD}${chain}\nexport const go = () => ${last}(ctx, async () => {})\n`;
          const d = e1209(project([file("modules/m/alias.server.ts", src)]));
          expect(d, src).toHaveLength(1);
          expect({ line: d[0]?.line, col: d[0]?.col }).toEqual(at(src, `${last}(ctx`));
        }),
        { seed: SEED, numRuns: 8 },
      );
    },
    CHECK_CASE_BOUND,
  );

  test(
    "`task` through a re-export in a file only a server-only file imports is one E1209 at the call, and the re-export is none",
    () => {
      const re = "export { task as spawn } from '@keel/reactive'\n";
      const src = `import { spawn } from './re.ts'\nimport type { Ctx } from '@keel/ctx'\ndeclare const ctx: Ctx\nexport const go = () => spawn(ctx, async () => {})\n`;
      const d = e1209(project([file("modules/m/re.ts", re), file("modules/m/load.server.ts", src)]));
      expect(d).toHaveLength(1);
      expect(d[0]?.path).toBe("modules/m/load.server.ts");
      expect({ line: d[0]?.line, col: d[0]?.col }).toEqual(at(src, "spawn(ctx"));
    },
    CHECK_CASE_BOUND,
  );

  test(
    "`task(ctx, work)` in `modules/m/util.ts` imported only by `modules/m/load.server.ts` is one E1209 at the call",
    () => {
      const util = `${HEAD}export const later = () => ${CALL}\n`;
      const load = "import { later } from './util.ts'\nexport const go = () => later()\n";
      const d = e1209(project([file("modules/m/util.ts", util), file("modules/m/load.server.ts", load)]));
      expect(d).toHaveLength(1);
      expect(d[0]?.path).toBe("modules/m/util.ts");
      expect({ line: d[0]?.line, col: d[0]?.col }).toEqual(at(util, "task(ctx"));
    },
    CHECK_CASE_BOUND,
  );

  test(
    "`task(ctx, work)` in `modules/m/util.ts` that a client file also imports is none",
    () => {
      const util = `${HEAD}export const later = () => ${CALL}\n`;
      const load = "import { later } from './util.ts'\nexport const go = () => later()\n";
      const page = "import { later } from './util.ts'\nexport default function Page() { later(); return null }\n";
      const d = e1209(
        project([
          file("modules/m/util.ts", util),
          file("modules/m/load.server.ts", load),
          file("modules/m/Page.tsx", page),
        ]),
      );
      expect(d).toEqual([]);
    },
    CHECK_CASE_BOUND,
  );

  test(
    "`task(ctx, work)` in `modules/m/Page.tsx` is none",
    () => {
      const src = `${HEAD}export default function Page() {\n  ${CALL}\n  return null\n}\n`;
      expect(e1209(project([file("modules/m/Page.tsx", src)]))).toEqual([]);
    },
    CHECK_CASE_BOUND,
  );
});
