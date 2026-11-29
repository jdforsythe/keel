// Spec: k.failures, clause "`observe(ctx, ['error'], () => {})`, `observe(ctx, ['error'], (_e) => {})` and `observe(ctx, ['error', 'net'], (e) => { if (e.kind === 'net') use(1) })` are one E1456 each at the function, message `error observer does not read the event`; `observe(ctx, ['error'], (e) => report(e.error))`, `observe(ctx, '*', () => {})` and `observe(ctx, ['net'], () => {})` are none."
// Spec: k.failures, clause "With `save` typed `() => Promise<void>`, `function drop(_x: unknown): void {}` and `function hand<T>(_x: T): void {}` in `modules/m/drop.ts` and `class Holder { constructor(readonly p: Promise<void>) {} }`, the statements `drop(save())`, `hand(save())` and `String(save())` are one E1456 each at `save`, message `promise given where its type is lost: await it, or type the parameter as a promise`; `const h = new Holder(save())` followed by `await h.p` is no E1456."
// Seed 1337 (the property below). The type pass is on. Fixtures are source text in `modules/m/Page.ts` (and `modules/m/drop.ts`) of an in-memory project; `ctx` is `declare`d as the `Ctx` type.
// ASSUMPTION (spec silent): "at the function" is the line and column of the function's first character, the `(` of an arrow's parameter list.
// "At `save`" is the first character of the argument. The whole list of E1456 of the project is asserted, so `drop` and `hand`, whose parameters keep no carrier, add none of their own.
import { check } from "@keel/check";
import fc from "fast-check";
import { describe, expect, test } from "vitest";
import { CHECK_CASE_BOUND } from "./check-time.ts";
import { file, manifest, of, at, SEED, type Files } from "./failures-support.ts";

const MSG = "error observer does not read the event";
const PATH = "modules/m/Page.ts";
const HEAD = `import { observe } from '@keel/ctx'
import type { Ctx } from '@keel/ctx'
declare const ctx: Ctx
declare const use: (p: unknown) => void
declare const report: (e: unknown) => void
`;
const src = (call: string): string => `${HEAD}export const off = ${call}\n`;
const e1456 = (source: string, extra: Files = []) =>
  of(check([manifest(), file(PATH, source), ...extra], {}).diagnostics, "E1456");

describe("k.failures Taking a failure: an observer naming `'error'` that does not read the event", () => {
  const BAD: readonly [string, string][] = [
    ["observe(ctx, ['error'], () => {})", "() => {}"],
    ["observe(ctx, ['error'], (_e) => {})", "(_e) => {}"],
    ["observe(ctx, ['error', 'net'], (e) => { if (e.kind === 'net') use(1) })", "(e) => { if"],
  ];
  for (const [call, fnAnchor] of BAD) {
    test(
      `\`${call}\` is one E1456 at the function, message \`${MSG}\``,
      () => {
        const source = src(call);
        const d = e1456(source);
        expect(d).toHaveLength(1);
        expect(d[0]?.message).toBe(MSG);
        expect(d[0]?.path).toBe(PATH);
        expect({ line: d[0]?.line, col: d[0]?.col }).toEqual(at(source, fnAnchor));
      },
      CHECK_CASE_BOUND,
    );
  }

  test(
    "`observe(ctx, ['error'], (e) => report(e.error))`, `observe(ctx, '*', () => {})` and `observe(ctx, ['net'], () => {})` are none",
    () => {
      for (const call of [
        "observe(ctx, ['error'], (e) => report(e.error))",
        "observe(ctx, '*', () => {})",
        "observe(ctx, ['net'], () => {})",
      ]) {
        expect(e1456(src(call)), call).toEqual([]);
      }
    },
    CHECK_CASE_BOUND,
  );

  test(
    "for any generated parameter name, an `['error']` observer that gives it to a call, returns or throws it is none, and one that never uses it, or only under `void`, is one E1456",
    () => {
      const name = fc
        .stringMatching(/^[a-z]{3,8}$/)
        .filter(
          (v) =>
            !["void", "report", "use", "observe", "ctx", "throw", "return", "const", "async", "error", "kind"].includes(
              v,
            ),
        );
      fc.assert(
        fc.property(name, (p) => {
          for (const reads of [`(${p}) => report(${p})`, `(${p}) => { throw ${p} }`, `(${p}) => report(${p}.error)`]) {
            expect(e1456(src(`observe(ctx, ['error'], ${reads})`)), reads).toEqual([]);
          }
          for (const drops of ["() => {}", `(_${p}) => {}`, `(${p}) => { void ${p} }`, `(${p}) => {}`]) {
            expect(e1456(src(`observe(ctx, ['error'], ${drops})`)), drops).toHaveLength(1);
          }
        }),
        { seed: SEED, numRuns: 12 },
      );
    },
    CHECK_CASE_BOUND,
  );
});

describe("k.failures Sinks 4: a promise given to other code reaches a sink only where the type it meets keeps it", () => {
  const DROP = file(
    "modules/m/drop.ts",
    "export function drop(_x: unknown): void {}\nexport function hand<T>(_x: T): void {}\nexport class Holder { constructor(readonly p: Promise<void>) {} }\n",
  );
  const body = (stmt: string): string =>
    `import { drop, hand, Holder } from './drop.ts'\nimport type { Result, KeelError } from '@keel/schema'\ndeclare const save: () => Promise<void>\ndeclare const use: (p: unknown) => void\nexport async function f() {\n  ${stmt}\n}\n`;
  const LOST = "promise given where its type is lost: await it, or type the parameter as a promise";
  const FORMS = ["drop(save())", "hand(save())", "String(save())"];
  for (const stmt of FORMS) {
    test(
      `\`${stmt}\` is one E1456 at \`save\`, message \`${LOST}\``,
      () => {
        const source = body(stmt);
        const d = of(check([manifest(), DROP, file("modules/m/a.server.ts", source)], {}).diagnostics, "E1456");
        expect(d, stmt).toHaveLength(1);
        expect(d[0]?.path).toBe("modules/m/a.server.ts");
        expect(d[0]?.message).toBe(LOST);
        expect({ line: d[0]?.line, col: d[0]?.col }).toEqual(at(source, "save())"));
      },
      CHECK_CASE_BOUND,
    );
  }

  test(
    "`const h = new Holder(save())` followed by `await h.p` is no E1456",
    () => {
      const source = body("const h = new Holder(save())\n  await h.p");
      const d = check([manifest(), DROP, file("modules/m/a.server.ts", source)], {}).diagnostics;
      expect(of(d, "E1456")).toEqual([]);
    },
    CHECK_CASE_BOUND,
  );

  test(
    "for any generated callee name, a promise given to a project function typed `unknown` or an uncarried type parameter is one E1456 at the argument, and given to one typed `Promise<void>` that awaits it, none",
    () => {
      const callee = fc
        .stringMatching(/^[a-z]{4,8}$/)
        .filter(
          (v) =>
            ![
              "save",
              "use",
              "hand",
              "drop",
              "void",
              "async",
              "await",
              "const",
              "class",
              "enum",
              "type",
              "this",
              "null",
              "true",
              "from",
              "with",
            ].includes(v),
        );
      fc.assert(
        fc.property(callee, fc.constantFrom("unknown", "T", "Promise<void>"), (c, ty) => {
          const decl =
            ty === "Promise<void>"
              ? `export async function ${c}(x: Promise<void>): Promise<void> {\n  await x\n}\n`
              : `export function ${c}${ty === "T" ? "<T>" : ""}(_x: ${ty}): void {}\n`;
          const dropFile = file("modules/m/drop.ts", decl);
          const call = ty === "Promise<void>" ? `await ${c}(save())` : `${c}(save())`;
          const source = `import { ${c} } from './drop.ts'\ndeclare const save: () => Promise<void>\nexport async function f() {\n  ${call}\n}\n`;
          const d = of(check([manifest(), dropFile, file("modules/m/a.server.ts", source)], {}).diagnostics, "E1456");
          if (ty === "Promise<void>") {
            expect(d, `${c} ${ty}`).toEqual([]);
            return;
          }
          expect(d, `${c} ${ty}`).toHaveLength(1);
          expect({ line: d[0]?.line, col: d[0]?.col }, `${c} ${ty}`).toEqual(at(source, "save())"));
        }),
        { seed: SEED, numRuns: 9 },
      );
    },
    CHECK_CASE_BOUND,
  );
});
