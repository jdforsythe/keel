// Spec: k.failures, clause "In `modules/m/unsafe/a.ts` inside an `unsafe` callback, and in a library's `src/a.ts`, `save().then(() => {}, () => {})`, `save().catch(() => {})`, `await Promise.allSettled([save()])` and `await Promise.any([save()])` are one E1452 each."
// Seed 1337 (the property below). The type pass is on. Fixtures are source text over in-memory file maps; `save` is `declare`d `() => Promise<void>`.
// The `unsafe` call is built from a constant so this file's own source holds no literal call, only fixture text does (as errors-E1456-floating.test.ts).
// The library is an installed one (k.library) at `node_modules/@acme/charts`, laid out as in errors-E1456-floating.test.ts; its `src/a.ts` holds the statement.
// ASSUMPTION (spec silent): the two `await` forms sit in an `async` body: the `unsafe` callback is `async () => { … }`, and the library's statement is inside `export async function f()`.
import { check } from "@keel/check";
import fc from "fast-check";
import { describe, expect, test } from "vitest";
import { CHECK_CASE_BOUND } from "./check-time.ts";
import { type Files, SEED, file, of } from "./failures-support.ts";
import { manifestFile } from "./module-support.ts";

const U = "unsafe";
const FORMS = [
  "save().then(() => {}, () => {})",
  "save().catch(() => {})",
  "await Promise.allSettled([save()])",
  "await Promise.any([save()])",
] as const;

const UNSAFE_PATH = "modules/m/unsafe/a.ts";
const unsafeFile = (stmt: string, name = "save"): string =>
  `declare const ${name}: () => Promise<void>\nfunction ${U}<T>(reason: string, fn: () => T): T { return fn() }\nexport const a = ${U}('one two three four five six seven eight', async () => { ${stmt} })\n`;
const inUnsafe = (stmt: string, name = "save") =>
  of(check([manifestFile({ id: "m", deps: [] }), file(UNSAFE_PATH, unsafeFile(stmt, name))], {}).diagnostics, "E1452");

const ROOT = "node_modules/@acme/charts";
const LIB_PATH = `${ROOT}/src/a.ts`;
const LEDGER = `${JSON.stringify({ version: 1, unsafe: 0, hostElements: 0, rungs: {}, mutation: {}, exports: [], clauses: [], a11y: [] })}\n`;
const lib = (source: string): Files => [
  manifestFile({ id: "shop", deps: ["@acme/charts"] }),
  file(
    `${ROOT}/package.json`,
    JSON.stringify({ name: "@acme/charts", version: "1.0.0", type: "module", keel: "library" }),
  ),
  manifestFile({ id: "charts", deps: [], capabilities: [], exports: [] }, ROOT),
  file(`${ROOT}/.keel/ledger.json`, LEDGER),
  file(LIB_PATH, source),
];
const libFile = (stmt: string, name = "save"): string =>
  `declare const ${name}: () => Promise<void>\nexport async function f() {\n  ${stmt}\n}\n`;
const inLibrary = (stmt: string, name = "save") => of(check(lib(libFile(stmt, name)), {}).diagnostics, "E1452");

describe("k.failures Taking a failure: a rejection handler is refused in an `unsafe` range and in a library's files", () => {
  for (const stmt of FORMS) {
    test(
      `\`${stmt}\` in \`modules/m/unsafe/a.ts\` inside an \`unsafe\` callback is one E1452`,
      () => {
        const d = inUnsafe(stmt);
        expect(d).toHaveLength(1);
        expect(d[0]?.path).toBe(UNSAFE_PATH);
        expect(d[0]?.line).toBe(3);
      },
      CHECK_CASE_BOUND,
    );

    test(
      `\`${stmt}\` in a library's \`src/a.ts\` is one E1452`,
      () => {
        const d = inLibrary(stmt);
        expect(d).toHaveLength(1);
        expect(d[0]?.path).toBe(LIB_PATH);
        expect(d[0]?.line).toBe(3);
      },
      CHECK_CASE_BOUND,
    );
  }

  test(
    "for any generated name of the promise-returning function, each of the four forms is one E1452 in the `unsafe` range and in the library",
    () => {
      const name = fc
        .stringMatching(/^[a-z]{3,8}$/)
        .filter(
          (v) =>
            ![
              "unsafe",
              "await",
              "async",
              "then",
              "catch",
              "const",
              "function",
              "export",
              "declare",
              "return",
              "reason",
              "void",
              "any",
            ].includes(v),
        );
      fc.assert(
        fc.property(name, fc.constantFrom(...FORMS), (n, form) => {
          const stmt = form.replace("save", n);
          expect(inUnsafe(stmt, n), `unsafe: ${stmt}`).toHaveLength(1);
          expect(inLibrary(stmt, n), `library: ${stmt}`).toHaveLength(1);
        }),
        { seed: SEED, numRuns: 12 },
      );
    },
    CHECK_CASE_BOUND,
  );
});
