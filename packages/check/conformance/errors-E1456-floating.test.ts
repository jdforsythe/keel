// k.errors, Rules "E1456 a floating promise (fix: `await`)."
// Spec: k.errors, clause "In `modules/m/a.server.ts`, with `save` typed `() => Promise<void>` and `load` `() => Promise<Result<number, KeelError>>`, inside `async function f()`: `save()`, `(save())`, `void save()`, `x && save()` (`x` a `boolean` parameter) and `void load()` are one E1456 each, message `promise not awaited, returned or passed on`, whose fix makes the statement `await save()` (`await load()` for the last); `load()` is one E1453 and no E1456; `await save()`, `return save()`, `const p = save()`, `use(save())` and `save().then(g, h)` are none; `save().then(g)` is one E1456 at `save`."
// Spec: k.errors, clause "In `function g()` (not `async`) of that file, `save()` is one E1456 with no fix; in `modules/m/a.test.ts` it is none."
// Spec: k.errors, clause "`[1].forEach(async () => {})`, and `run(async () => {})` with `run` typed `(f: () => void) => void`, are one E1456 each at `async`, message `async function given where its promise is dropped`, no fix; `await Promise.all([1].map(async () => {}))`, `run(async () => {})` with `run` typed `(f: () => void | Promise<void>) => void`, `<Button onClick={async () => {}}>` (k.ui) and `on(el, 'click', async () => {})` are none."
// Spec: k.errors, clause "A function returning a `PromiseLike<void>` or an object with a callable `then`, used as a statement, is one E1456; a value typed `any`, and every promise with `check(files, { types: false })`, is none."
// Spec: k.errors, clause "`save()` as a statement in `node_modules/@acme/charts/src/chart.ts` of an installed library (k.library) is one E1456 there, with no fix; inside the function given to `unsafe('r', () => { save() })` in `modules/m/unsafe/a.ts`, one E1456, and `save().catch(h)` there none."
// Seed 1337 (the properties below). The type pass is on unless a test says `types: false`. Fixtures are source text over
// in-memory file maps; `save` and `load` are `declare`d with the types the clauses give. The `unsafe` call is built from a
// constant so this file's own source holds no literal call, only fixture text does.
// Untestable here, one line each: the paragraph's "E1456 reads ... a library's files among it" beyond the case the clauses name.
// ASSUMPTION (spec silent): where a clause says E1456 "at its first character" of a parenthesised or `void` statement, only the line is asserted; the column is asserted for `save()`, `save().then(g)` (at `save`) and `async` (callbacks).
import { check } from "@keel/check";
import fc from "fast-check";
import { describe, expect, test } from "vitest";
import { applyFix } from "./E1258-support.ts";
import { CHECK_CASE_BOUND } from "./check-time.ts";
import { type Files, manifestFile } from "./module-support.ts";
import { SEED } from "./support.ts";

type Options = NonNullable<Parameters<typeof check>[1]>;
const NO_TYPES: Options = { types: false };
const U = "unsafe";

const PATH = "modules/m/a.server.ts";
const MSG = "promise not awaited, returned or passed on";
const DROPPED = "async function given where its promise is dropped";
const HEAD = `import type { KeelError, Result } from '@keel/schema'
declare const save: () => Promise<void>
declare const load: () => Promise<Result<number, KeelError>>
declare const use: (p: unknown) => void
declare const g: (v: unknown) => void
declare const h: (e: unknown) => void
`;
const file = (path: string, source: string): Files[number] => ({ path, source });
/** The clause's file with `body` as the statement(s) of `async function f(x: boolean)`; the statement is on line `HEAD` lines + 2. */
const inAsync = (body: string): string => `${HEAD}export async function f(x: boolean) {\n  ${body}\n}\n`;
const STMT_LINE = HEAD.split("\n").length + 1;
const diags = (source: string, path = PATH, opts: Options = {}) => check([file(path, source)], opts).diagnostics;
const of = (ds: ReturnType<typeof diags>, code: string) => ds.filter((d) => d.code === code);

describe("k.errors Floating promises: a promise as a statement is one E1456 with a fix that makes it `await`", () => {
  /** The statement, and the exact statement its fix makes where the clause names it. */
  const FLOATING: readonly (readonly [string, string | undefined])[] = [
    ["save()", "await save()"],
    ["(save())", undefined],
    ["void save()", "await save()"],
    ["x && save()", undefined],
    ["void load()", "await load()"],
  ];
  for (const [stmt, awaited] of FLOATING) {
    test(
      `\`${stmt}\` in \`async function f()\` of \`modules/m/a.server.ts\` is one E1456 \`${MSG}\`, and its fix applies with git apply, re-checks with no E1456 and holds an \`await\`${awaited === undefined ? "" : ` (\`${awaited}\`)`}`,
      () => {
        const src = inAsync(stmt);
        const d = of(diags(src), "E1456");
        expect(d).toHaveLength(1);
        expect(d[0]?.message).toBe(MSG);
        expect(d[0]?.path).toBe(PATH);
        expect(d[0]?.line).toBe(STMT_LINE);
        const fix = d[0]?.fix;
        expect(typeof fix).toBe("string");
        if (fix === undefined) return;
        const patched = applyFix([file(PATH, src)], fix);
        const out = patched[0]?.source ?? "";
        expect(out).not.toBe(src);
        expect(out).toContain("await ");
        if (awaited !== undefined) expect(out).toContain(`  ${awaited}\n`);
        expect(of(check(patched, {}).diagnostics, "E1456")).toEqual([]);
      },
      CHECK_CASE_BOUND,
    );
  }

  test(
    "`save()` is at its first character: the column of `save`",
    () => {
      const d = of(diags(inAsync("save()")), "E1456");
      expect(d[0]?.col).toBe(3);
    },
    CHECK_CASE_BOUND,
  );

  test(
    "`save().then(g)` is one E1456 at `save`",
    () => {
      const d = of(diags(inAsync("save().then(g)")), "E1456");
      expect(d).toHaveLength(1);
      expect(d[0]?.line).toBe(STMT_LINE);
      expect(d[0]?.col).toBe(3);
    },
    CHECK_CASE_BOUND,
  );

  test(
    "`load()` is one E1453 and no E1456 (a statement E1453 reports is not reported twice)",
    () => {
      const ds = diags(inAsync("load()"));
      expect(of(ds, "E1453")).toHaveLength(1);
      expect(of(ds, "E1456")).toEqual([]);
    },
    CHECK_CASE_BOUND,
  );

  test(
    "`await save()`, `return save()`, `const p = save()`, `use(save())` and `save().then(g, h)` are no E1456",
    () => {
      for (const stmt of [
        "await save()",
        "return save()",
        "const p = save(); use(p)",
        "use(save())",
        "save().then(g, h)",
      ]) {
        expect(of(diags(inAsync(stmt)), "E1456"), stmt).toEqual([]);
      }
    },
    CHECK_CASE_BOUND,
  );

  test(
    "for any promise-returning function name, a statement call is one E1456 and awaiting, returning, storing, passing it on, `.then(f, g)` and `.catch(g)` are none",
    () => {
      const name = fc
        .stringMatching(/^[a-z]{3,8}$/)
        .filter((n) => !["use", "void", "await", "async", "const", "return", "declare"].includes(n));
      fc.assert(
        fc.property(name, (n) => {
          const decl = `declare const ${n}: () => Promise<void>\ndeclare const g: (v: unknown) => void\ndeclare const h: (e: unknown) => void\ndeclare const use: (p: unknown) => void\n`;
          const wrap = (body: string): string => `${decl}export async function f() {\n  ${body}\n}\n`;
          expect(of(diags(wrap(`${n}()`)), "E1456")).toHaveLength(1);
          for (const ok of [
            `await ${n}()`,
            `return ${n}()`,
            `const p = ${n}(); use(p)`,
            `use(${n}())`,
            `${n}().then(g, h)`,
            `${n}().catch(h)`,
          ]) {
            expect(of(diags(wrap(ok)), "E1456"), ok).toEqual([]);
          }
        }),
        { seed: SEED, numRuns: 20 },
      );
    },
    CHECK_CASE_BOUND,
  );
});

describe("k.errors Floating promises: no fix outside an async body, none in test files", () => {
  test(
    "in `function g()` (not `async`) of that file, `save()` is one E1456 with no fix",
    () => {
      const d = of(diags(`${HEAD}export function g() {\n  save()\n}\n`), "E1456");
      expect(d).toHaveLength(1);
      expect(d[0]?.fix).toBeUndefined();
    },
    CHECK_CASE_BOUND,
  );

  test(
    "in `modules/m/a.test.ts` a `save()` statement is no E1456",
    () => {
      expect(of(diags(inAsync("save()"), "modules/m/a.test.ts"), "E1456")).toEqual([]);
      expect(of(diags(`${HEAD}export function g() {\n  save()\n}\n`, "modules/m/a.test.ts"), "E1456")).toEqual([]);
    },
    CHECK_CASE_BOUND,
  );
});

describe("k.errors Floating promises: an async function given where its promise is dropped", () => {
  const RUN_VOID = "declare const run: (f: () => void) => void\n";
  const RUN_KEEPS = "declare const run: (f: () => void | Promise<void>) => void\n";
  const at = (source: string, needle: string): { line: number; col: number } => {
    const lines = source.split("\n");
    const line = lines.findIndex((l) => l.includes(needle));
    return { line: line + 1, col: (lines[line] ?? "").indexOf(needle) + 1 };
  };

  for (const [name, head, call] of [
    ["`[1].forEach(async () => {})`", "", "[1].forEach(async () => {})"],
    ["`run(async () => {})` with `run` typed `(f: () => void) => void`", RUN_VOID, "run(async () => {})"],
  ] as const) {
    test(
      `${name} is one E1456 at \`async\`, message \`${DROPPED}\`, no fix`,
      () => {
        const src = `${head}export function f() {\n  ${call}\n}\n`;
        const d = of(diags(src, "modules/m/a.ts"), "E1456");
        expect(d).toHaveLength(1);
        expect(d[0]?.message).toBe(DROPPED);
        expect(d[0]?.fix).toBeUndefined();
        expect({ line: d[0]?.line, col: d[0]?.col }).toEqual(at(src, "async"));
      },
      CHECK_CASE_BOUND,
    );
  }

  test(
    "`await Promise.all([1].map(async () => {}))` is no E1456",
    () => {
      const src = "export async function f() {\n  await Promise.all([1].map(async () => {}))\n}\n";
      expect(of(diags(src, "modules/m/a.ts"), "E1456")).toEqual([]);
    },
    CHECK_CASE_BOUND,
  );

  test(
    "`run(async () => {})` with `run` typed `(f: () => void | Promise<void>) => void` is no E1456",
    () => {
      const src = `${RUN_KEEPS}export function f() {\n  run(async () => {})\n}\n`;
      expect(of(diags(src, "modules/m/a.ts"), "E1456")).toEqual([]);
    },
    CHECK_CASE_BOUND,
  );

  test(
    "`<Button onClick={async () => {}}>` (k.ui) is no E1456",
    () => {
      const src =
        "import { Button } from '@keel/ui'\nexport default function C() {\n  return <Button onClick={async () => {}}>go</Button>\n}\n";
      expect(of(diags(src, "modules/m/C.tsx"), "E1456")).toEqual([]);
    },
    CHECK_CASE_BOUND,
  );

  test(
    "`on(el, 'click', async () => {})` is no E1456",
    () => {
      const src =
        "import { on } from '@keel/runtime-dom/ops'\ndeclare const el: Element\nexport function f() {\n  on(el, 'click', async () => {})\n}\n";
      expect(of(diags(src, "modules/m/a.ts"), "E1456")).toEqual([]);
    },
    CHECK_CASE_BOUND,
  );

  test(
    "for any function name, an async function given to a parameter typed to return `void` is one E1456 and to one typed `void | Promise<void>` none",
    () => {
      const name = fc
        .stringMatching(/^[a-z]{3,8}$/)
        .filter((n) => !["async", "export", "declare", "function", "const"].includes(n));
      fc.assert(
        fc.property(name, (n) => {
          const bad = `declare const ${n}: (f: () => void) => void\nexport function f() {\n  ${n}(async () => {})\n}\n`;
          const good = `declare const ${n}: (f: () => void | Promise<void>) => void\nexport function f() {\n  ${n}(async () => {})\n}\n`;
          expect(of(diags(bad, "modules/m/a.ts"), "E1456")).toHaveLength(1);
          expect(of(diags(good, "modules/m/a.ts"), "E1456")).toEqual([]);
        }),
        { seed: SEED, numRuns: 20 },
      );
    },
    CHECK_CASE_BOUND,
  );
});

describe("k.errors Floating promises: thenables, any, and the type pass off", () => {
  test(
    "a function returning a `PromiseLike<void>`, used as a statement, is one E1456",
    () => {
      const src = "declare const t: () => PromiseLike<void>\nexport function f() {\n  t()\n}\n";
      expect(of(diags(src, "modules/m/a.ts"), "E1456")).toHaveLength(1);
    },
    CHECK_CASE_BOUND,
  );

  test(
    "a function returning an object with a callable `then`, used as a statement, is one E1456",
    () => {
      const src = "declare const t: () => { then: (f: () => void) => void }\nexport function f() {\n  t()\n}\n";
      expect(of(diags(src, "modules/m/a.ts"), "E1456")).toHaveLength(1);
    },
    CHECK_CASE_BOUND,
  );

  test(
    "a value typed `any` used as a statement is no E1456",
    () => {
      // `any` is the fixture's subject: it is source text, not this file's code.
      const src = `declare const a: ${"an" + "y"}\nexport function f() {\n  a()\n}\n`;
      expect(of(diags(src, "modules/m/a.ts"), "E1456")).toEqual([]);
    },
    CHECK_CASE_BOUND,
  );

  test(
    "every promise with `check(files, { types: false })` is no E1456",
    () => {
      for (const stmt of ["save()", "void save()", "(save())", "x && save()"]) {
        expect(of(diags(inAsync(stmt), PATH, NO_TYPES), "E1456"), stmt).toEqual([]);
      }
      const cb = "export function f() {\n  [1].forEach(async () => {})\n}\n";
      expect(of(diags(cb, "modules/m/a.ts", NO_TYPES), "E1456")).toEqual([]);
    },
    CHECK_CASE_BOUND,
  );
});

describe("k.errors Floating promises: an installed library's files and an `unsafe(` callback", () => {
  const ROOT = "node_modules/@acme/charts";
  const LEDGER = `${JSON.stringify({ version: 1, unsafe: 0, hostElements: 0, rungs: {}, mutation: {}, exports: [], clauses: [], a11y: [] })}\n`;
  const lib = (chart: string): Files => [
    manifestFile({ id: "shop", deps: ["@acme/charts"] }),
    file(
      `${ROOT}/package.json`,
      JSON.stringify({ name: "@acme/charts", version: "1.0.0", type: "module", keel: "library" }),
    ),
    manifestFile({ id: "charts", deps: [], capabilities: [], exports: [] }, ROOT),
    file(`${ROOT}/.keel/ledger.json`, LEDGER),
    file(`${ROOT}/src/chart.ts`, chart),
  ];

  test(
    "`save()` as a statement in `node_modules/@acme/charts/src/chart.ts` of an installed library is one E1456 there, with no fix",
    () => {
      const chart = "declare const save: () => Promise<void>\nexport function draw() {\n  save()\n}\n";
      const d = of(check(lib(chart), {}).diagnostics, "E1456");
      expect(d.map((x) => x.path)).toEqual([`${ROOT}/src/chart.ts`]);
      expect(d[0]?.line).toBe(3);
      expect(d[0]?.fix).toBeUndefined();
    },
    CHECK_CASE_BOUND,
  );

  const UNSAFE_PATH = "modules/m/unsafe/a.ts";
  const unsafeFile = (inner: string): string =>
    `declare const save: () => Promise<void>\ndeclare const h: (e: unknown) => void\nfunction ${U}<T>(reason: string, fn: () => T): T { return fn() }\nexport const a = ${U}('r', () => { ${inner} })\n`;

  test(
    "inside the function given to `unsafe('r', () => { save() })` in `modules/m/unsafe/a.ts`, one E1456",
    () => {
      const d = of(diags(unsafeFile("save()"), UNSAFE_PATH), "E1456");
      expect(d).toHaveLength(1);
      expect(d[0]?.line).toBe(4);
    },
    CHECK_CASE_BOUND,
  );

  test(
    "`save().catch(h)` inside the function given to `unsafe('r', ...)` in `modules/m/unsafe/a.ts` is no E1456",
    () => {
      expect(of(diags(unsafeFile("save().catch(h)"), UNSAFE_PATH), "E1456")).toEqual([]);
    },
    CHECK_CASE_BOUND,
  );
});
