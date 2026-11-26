// Spec: k.failures, clause "`[1].forEach(() => load())` and `run(() => load())` with `run` typed `(f: () => void) => void` are one E1453 each at the function, message `Result returned where it is dropped`; `onClick: () => load()` on a `Button` is none."
// Seed 1337 (the property below). The type pass is on. Fixtures are source text; `load` is `() => Promise<Result<number, KeelError>>` (HEAD) or its synchronous form where a case says.
// ASSUMPTION (spec silent on the position): "at the function" is the line and column of the function's first character (`(` of an arrow's parameter list).
// ASSUMPTION (spec silent): E1453's message for a `Result` returned where it is dropped is the one the clause names, `Result returned where it is dropped`; k.failures's message clause names `Result discarded: ...` for the codes' other forms (see failures-messages.test.ts).
import fc from "fast-check";
import { describe, expect, test } from "vitest";
import { CHECK_CASE_BOUND } from "./check-time.ts";
import { HEAD, SEED, at, diagsOf, file, manifest, of } from "./failures-support.ts";

const MSG = "Result returned where it is dropped";
const RUN_VOID = "declare const run: (f: () => void) => void\n";
const SYNC = "declare const loadSync: () => Result<number, KeelError>\n";
const e1453 = (source: string, path = "modules/m/a.ts") => of(diagsOf([manifest(), file(path, source)]), "E1453");
const wrap = (stmt: string): string => `${HEAD}${RUN_VOID}${SYNC}export function f() {\n  ${stmt}\n}\n`;

describe("k.failures Results given to callbacks: a `Result` returned where the type it meets drops it", () => {
  for (const stmt of ["[1].forEach(() => load())", "run(() => load())"]) {
    test(
      `\`${stmt}\` with \`run\` typed \`(f: () => void) => void\` is one E1453 at the function, message \`${MSG}\``,
      () => {
        const src = wrap(stmt);
        const d = e1453(src);
        expect(d).toHaveLength(1);
        expect(d[0]?.message).toBe(MSG);
        expect({ line: d[0]?.line, col: d[0]?.col }).toEqual(at(src, "() => load()"));
      },
      CHECK_CASE_BOUND,
    );
  }

  test(
    "`onClick: () => load()` on a `Button` is none",
    () => {
      const src = `import { Button } from '@keel/ui'\nimport type { KeelError, Result } from '@keel/schema'\ndeclare const load: () => Promise<Result<number, KeelError>>\nexport default function C() {\n  return <Button onClick={() => load()}>go</Button>\n}\n`;
      expect(e1453(src, "modules/m/C.tsx")).toEqual([]);
    },
    CHECK_CASE_BOUND,
  );

  test(
    "for any callee that drops its callback's return, a function returning a `Result` or a promise of one is one E1453, and one returning another value is none",
    () => {
      fc.assert(
        fc.property(
          fc.constantFrom("[1].forEach(F)", "run(F)", "[1].map(F).length"),
          fc.constantFrom("() => load()", "() => loadSync()", "async () => load()"),
          (call, fn) => {
            const stmt = call.replace("F", fn);
            const isDropping = !call.includes("map");
            const d = e1453(wrap(stmt)).filter((x) => x.message === MSG);
            if (isDropping) expect(d, stmt).toHaveLength(1);
            else expect(d, stmt).toEqual([]);
          },
        ),
        { seed: SEED, numRuns: 9 },
      );
    },
    CHECK_CASE_BOUND,
  );
});
