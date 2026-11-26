// k.errors, Rules "E1456 a floating promise (fix: `await`)."
// Spec: k.errors, clause "`const h: Handler = () => seen.push(1)` and `const a: Handler<[number]> = async (n) => { await use(n) }` compile; a library prop `onSelect: (key: string) => void` given `async (k) => { await use(k) }` in `modules/m/Page.tsx` is one E1456 at `async` there, and given the same argument as a `Handler<[string]>` prop, none; in that library, `onClick: () => { props.onSelect(k) }` with `onSelect` a `Handler<[string]>` is one E1456 at `props`, and `onClick: () => props.onSelect(k)` none."
// Spec: k.errors, clause "In `modules/m/Page.tsx`, `run({ async done() {} })` with `run` typed `(o: { done: () => void }) => void`, and `el.addEventListener('click', async () => {})` in a library's `src/a.ts`, are one E1456 each; `drop(async () => {})` with `function drop(f: () => unknown) { f() }` in `modules/m/drop.ts` is one E1456, and `attempt(async () => {})` none."
// ASSUMPTION (spec silent on where): each E1456 is asserted at the line of `async` in the file that holds the argument; `attempt(async () => {})` is stored in an exported const so the statement itself is not what is judged.
// Seed 1337 (the properties below). The type pass is on. `Handler` is imported by the fixtures from `@keel/runtime-dom`, as the clause's `Handler` is.
// The library is an installed one (k.library) at `node_modules/@acme/menu`, whose `Menu` takes the prop the clause names, so the app's argument meets a library's declared type; its files are read as app code (k.errors).
// "compile" is asserted as no E1751 (a TypeScript error) and no E1456 for the file holding both declarations.
// ASSUMPTION: "at `props`" and "at `async`" are line and column of those tokens; the library's `onClick` lives in `src/Item.ts` of the library, the path asserted.
import { check } from "@keel/check";
import fc from "fast-check";
import { describe, expect, test } from "vitest";
import { CHECK_CASE_BOUND } from "./check-time.ts";
import { type Files, manifestFile } from "./module-support.ts";
import { SEED } from "./support.ts";

const ROOT = "node_modules/@acme/menu";
const LEDGER = `${JSON.stringify({ version: 1, unsafe: 0, hostElements: 0, rungs: {}, mutation: {}, exports: [], clauses: [], a11y: [] })}\n`;
const DROPPED = "async function given where its promise is dropped";
const file = (path: string, source: string): Files[number] => ({ path, source });
const of = <T extends { code: string }>(ds: readonly T[], code: string): T[] => ds.filter((d) => d.code === code);
const at = (source: string, needle: string): { line: number; col: number } => {
  const lines = source.split("\n");
  const line = lines.findIndex((l) => l.includes(needle));
  return { line: line + 1, col: (lines[line] ?? "").indexOf(needle) + 1 };
};

/** The app's `shop` module and the installed library `@acme/menu`; `propType` types `Menu`'s `onSelect`, `item` is the library's `src/Item.ts`. */
const project = (propType: string, page: string, item = "export const item = (): number => 1\n"): Files => [
  manifestFile({ id: "shop", deps: ["@acme/menu"] }),
  file("modules/shop/Page.tsx", page),
  file(
    `${ROOT}/package.json`,
    JSON.stringify({
      name: "@acme/menu",
      version: "1.0.0",
      type: "module",
      keel: "library",
      exports: { ".": { keel: "./src/index.ts", default: "./index.js" } },
    }),
  ),
  file(`${ROOT}/index.js`, "export {}\n"),
  manifestFile({ id: "menu", deps: [], capabilities: [], exports: ["Menu"] }, ROOT),
  file(`${ROOT}/.keel/ledger.json`, LEDGER),
  file(
    `${ROOT}/src/index.ts`,
    `import type { Handler } from '@keel/runtime-dom'\nexport const Menu = (props: { onSelect: ${propType.replace("HANDLER", "Handler<[string]>")} }): number => (props ? 1 : 0)\n`,
  ),
  file(`${ROOT}/src/Item.ts`, item),
];
const PAGE = (arg: string): string =>
  `import { Menu } from '@acme/menu'\ndeclare const use: (k: string) => Promise<void>\nexport const view = Menu({ onSelect: ${arg} })\n`;
const ASYNC_ARG = "async (k) => { await use(k) }";

describe("k.errors Floating promises: Handler and a library's callbacks", () => {
  test(
    "`const h: Handler = () => seen.push(1)` and `const a: Handler<[number]> = async (n) => { await use(n) }` compile",
    () => {
      const src = `import type { Handler } from '@keel/runtime-dom'\ndeclare const seen: number[]\ndeclare const use: (n: number) => Promise<void>\nexport const h: Handler = () => seen.push(1)\nexport const a: Handler<[number]> = async (n) => { await use(n) }\n`;
      const ds = check([file("modules/m/a.ts", src)], {}).diagnostics;
      expect(of(ds, "E1751")).toEqual([]);
      expect(of(ds, "E1456")).toEqual([]);
    },
    CHECK_CASE_BOUND,
  );

  test(
    "an expression body of any type fits a `Handler`, an `async` one fits it too, for generated bodies",
    () => {
      fc.assert(
        fc.property(
          fc.constantFrom("seen.push(1)", "1", "'s'", "undefined", "seen.length > 0", "[seen]"),
          fc.boolean(),
          (body, isAsync) => {
            const fn = isAsync ? "async () => { await use(0) }" : `() => ${body}`;
            const src = `import type { Handler } from '@keel/runtime-dom'\ndeclare const seen: number[]\ndeclare const use: (n: number) => Promise<void>\nexport const h: Handler = ${fn}\n`;
            const ds = check([file("modules/m/a.ts", src)], {}).diagnostics;
            expect(of(ds, "E1751")).toEqual([]);
            expect(of(ds, "E1456")).toEqual([]);
          },
        ),
        { seed: SEED, numRuns: 6 },
      );
    },
    CHECK_CASE_BOUND,
  );

  test(
    "a library prop `onSelect: (key: string) => void` given `async (k) => { await use(k) }` in `modules/m/Page.tsx` is one E1456 at `async` there",
    () => {
      const page = PAGE(ASYNC_ARG);
      const d = check(project("(key: string) => void", page), {}).diagnostics.filter((x) => x.code === "E1456");
      expect(d).toHaveLength(1);
      expect(d[0]?.path).toBe("modules/shop/Page.tsx");
      expect(d[0]?.message).toBe(DROPPED);
      expect({ line: d[0]?.line, col: d[0]?.col }).toEqual(at(page, "async"));
    },
    CHECK_CASE_BOUND,
  );

  test(
    "the same argument given to a `Handler<[string]>` prop is no E1456",
    () => {
      const d = check(project("HANDLER", PAGE(ASYNC_ARG)), {}).diagnostics;
      expect(of(d, "E1456")).toEqual([]);
      expect(of(d, "E1751")).toEqual([]);
    },
    CHECK_CASE_BOUND,
  );

  const ITEM = (body: string): string =>
    `import type { Handler } from '@keel/runtime-dom'\ndeclare const k: string\nexport const item = (props: { onSelect: Handler<[string]> }) => ({ onClick: ${body} })\n`;

  test(
    "in that library, `onClick: () => { props.onSelect(k) }` with `onSelect` a `Handler<[string]>` is one E1456 at `props`",
    () => {
      const item = ITEM("() => { props.onSelect(k) }");
      const d = check(project("HANDLER", PAGE(ASYNC_ARG), item), {}).diagnostics.filter((x) => x.code === "E1456");
      expect(d).toHaveLength(1);
      expect(d[0]?.path).toBe(`${ROOT}/src/Item.ts`);
      expect({ line: d[0]?.line, col: d[0]?.col }).toEqual(at(item, "props.onSelect(k)"));
    },
    CHECK_CASE_BOUND,
  );

  test(
    "in that library, `onClick: () => props.onSelect(k)` is no E1456",
    () => {
      const item = ITEM("() => props.onSelect(k)");
      const d = check(project("HANDLER", PAGE(ASYNC_ARG), item), {}).diagnostics;
      expect(of(d, "E1456")).toEqual([]);
      expect(of(d, "E1751")).toEqual([]);
    },
    CHECK_CASE_BOUND,
  );
});

describe("k.errors Floating promises: a method in shorthand, a listener union and `unknown` where a promise is dropped", () => {
  const M = (path: string, source: string): Files => [manifestFile({ id: "m" }), file(path, source)];
  const e1456 = (files: Files) => of(check(files, {}).diagnostics, "E1456");

  test(
    "in `modules/m/Page.tsx`, `run({ async done() {} })` with `run` typed `(o: { done: () => void }) => void` is one E1456 at `async`",
    () => {
      const src =
        "declare const run: (o: { done: () => void }) => void\nexport function f() {\n  run({ async done() {} })\n}\n";
      const d = e1456(M("modules/m/Page.tsx", src));
      expect(d).toHaveLength(1);
      expect(d[0]?.path).toBe("modules/m/Page.tsx");
      expect({ line: d[0]?.line, col: d[0]?.col }).toEqual(at(src, "async"));
    },
    CHECK_CASE_BOUND,
  );

  test(
    "for any generated member name, an `async` method in shorthand and an `async` arrow property given where `() => void` is expected are one E1456 each, and a `() => void | Promise<void>` member is none",
    () => {
      fc.assert(
        fc.property(
          fc
            .stringMatching(/^[a-z]{3,8}$/)
            .filter((n) => !["async", "function", "const", "export", "declare"].includes(n)),
          (n) => {
            const head = (t: string): string =>
              `declare const run: (o: { ${n}: ${t} }) => void\nexport function f() {\n`;
            const method = `${head("() => void")}  run({ async ${n}() {} })\n}\n`;
            const arrow = `${head("() => void")}  run({ ${n}: async () => {} })\n}\n`;
            const kept = `${head("() => void | Promise<void>")}  run({ async ${n}() {} })\n}\n`;
            expect(e1456(M("modules/m/Page.tsx", method)), "method").toHaveLength(1);
            expect(e1456(M("modules/m/Page.tsx", arrow)), "arrow").toHaveLength(1);
            expect(e1456(M("modules/m/Page.tsx", kept)), "kept").toEqual([]);
          },
        ),
        { seed: SEED, numRuns: 10 },
      );
    },
    CHECK_CASE_BOUND,
  );

  test(
    "`el.addEventListener('click', async () => {})` in an installed library's `src/a.ts` is one E1456, a listener union (`EventListenerOrEventListenerObject`) read by its function members",
    () => {
      const a =
        "declare const el: HTMLElement\nexport function bind() {\n  el.addEventListener('click', async () => {})\n}\n";
      const files = [...project("HANDLER", PAGE(ASYNC_ARG)), file(`${ROOT}/src/a.ts`, a)];
      const d = e1456(files).filter((x) => x.path === `${ROOT}/src/a.ts`);
      expect(d).toHaveLength(1);
      expect({ line: d[0]?.line, col: d[0]?.col }).toEqual(at(a, "async"));
    },
    CHECK_CASE_BOUND,
  );

  test(
    "the same `addEventListener` call in app code is one E1456",
    () => {
      const call =
        "declare const el: HTMLElement\nexport function bind() {\n  el.addEventListener('click', async () => {})\n}\n";
      expect(e1456(M("modules/m/a.ts", call))).toHaveLength(1);
    },
    CHECK_CASE_BOUND,
  );

  test(
    "`drop(async () => {})` with `function drop(f: () => unknown) { f() }` in `modules/m/drop.ts` is one E1456 at `async`",
    () => {
      const use = "import { drop } from './drop.ts'\nexport function f() {\n  drop(async () => {})\n}\n";
      const files: Files = [
        manifestFile({ id: "m" }),
        file("modules/m/drop.ts", "export function drop(f: () => unknown) { f() }\n"),
        file("modules/m/use.ts", use),
      ];
      const d = e1456(files);
      expect(d).toHaveLength(1);
      expect(d[0]?.path).toBe("modules/m/use.ts");
      expect({ line: d[0]?.line, col: d[0]?.col }).toEqual(at(use, "async"));
    },
    CHECK_CASE_BOUND,
  );

  test(
    "for any generated helper name, an `async` function given to a project helper typed `(f: () => unknown) => void` is one E1456",
    () => {
      fc.assert(
        fc.property(
          fc
            .stringMatching(/^[a-z]{3,8}$/)
            .filter((n) => !["async", "function", "const", "export", "import"].includes(n)),
          (n) => {
            const files: Files = [
              manifestFile({ id: "m" }),
              file("modules/m/h.ts", `export function ${n}(f: () => unknown) { f() }\n`),
              file(
                "modules/m/use.ts",
                `import { ${n} } from './h.ts'\nexport function f() {\n  ${n}(async () => {})\n}\n`,
              ),
            ];
            expect(e1456(files), n).toHaveLength(1);
          },
        ),
        { seed: SEED, numRuns: 10 },
      );
    },
    CHECK_CASE_BOUND,
  );

  test(
    "`attempt(async () => {})` is no E1456: `unknown` in a kernel package's type does not count",
    () => {
      const src = "import { attempt } from '@keel/schema'\nexport const r = attempt(async () => {})\n";
      expect(e1456(M("modules/m/a.ts", src))).toEqual([]);
    },
    CHECK_CASE_BOUND,
  );
});
