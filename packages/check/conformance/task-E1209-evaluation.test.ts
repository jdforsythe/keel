// Spec: k.task, clause "In `modules/m/shared.ts`, imported by value from a `node` deployable's `routes.ts`, a `task(ctx, work)` call is one E1209 at check in each of: `go()` at the top level with `function go() { task(ctx, work) }` in the file; `(() => task(ctx, work))()`; `(function () { task(ctx, work) })()`; `new K()` at the top level with `class K { constructor() { task(ctx, work) } }`; `o.v` read at the top level with `const o = { get v() { task(ctx, work); return 1 } }`; `f()` at the top level with `function f(x = task(ctx, work)) {}`; `go()` at the top level with `go` imported from `modules/m/go.ts` that calls `task`; and `await import('./starts.ts')` at the top level with `starts.ts` calling `task` at its top level; `export function later() { task(ctx, work) }` never called at the top level is none."
// Spec: k.task, clause "A `client` deployable's `routes.ts` importing by value a file whose top level calls `task(ctx, work)` is one E1209 at check at the call; the same call in the file that calls `mount` is none."
// Seed 1337 (the import-graph property). The type pass is on. `topology.ts` lists module `m` on one deployable of the target a case names; `modules/m/routes.ts` imports `modules/m/shared.ts` by value.
// ASSUMPTION (spec silent on the position): "E1209 at check" is the path and the line and column of the `task(` call, in the file that holds it.
// ASSUMPTION (spec silent): "a deployable's `routes.ts`" is `modules/m/routes.ts` of a module the deployable lists; `export const routes = marker` uses the imported value, so the import is by value.
// ASSUMPTION (spec silent): the forms a call reaches only through a value check cannot resolve (a parameter, an object's property) are none at check; their run-time refusal is asserted in packages/cli/conformance/task-e1209-build.test.ts.
import { check } from "@keel/check";
import fc from "fast-check";
import { describe, expect, test } from "vitest";
import { type Adapter, topologyOf } from "./boundary-support.ts";
import { CHECK_CASE_BOUND } from "./check-time.ts";
import { type Files, manifestFile } from "./module-support.ts";
import { SEED } from "./support.ts";

const file = (path: string, source: string): Files[number] => ({ path, source });
const HEAD =
  "import { task } from '@keel/reactive'\nimport type { Ctx } from '@keel/ctx'\ndeclare const ctx: Ctx\ndeclare const work: (signal: AbortSignal) => Promise<unknown>\nexport const marker = 1\n";
const ROUTES = "import { marker } from './shared.ts'\nexport const routes = marker\n";
const e1209 = (files: Files) => check(files, {}).diagnostics.filter((d) => d.code === "E1209");
const at = (source: string, needle: string): { line: number; col: number } => {
  const lines = source.split("\n");
  const line = lines.findIndex((l) => l.includes(needle));
  return { line: line + 1, col: (lines[line] ?? "").indexOf(needle) + 1 };
};
const project = (adapter: Adapter, extra: Files): Files => [
  topologyOf({ web: { modules: ["m"], adapter } }),
  manifestFile({ id: "m" }),
  file("modules/m/routes.ts", ROUTES),
  ...extra,
];
const shared = (source: string): Files[number] => file("modules/m/shared.ts", source);

describe("k.task At evaluation: each form check follows, in `modules/m/shared.ts` imported by value from a `node` deployable's `routes.ts`", () => {
  const FORMS: readonly (readonly [string, string])[] = [
    [
      "`go()` at the top level with `function go() { task(ctx, work) }` in the file",
      "function go() { task(ctx, work) }\ngo()\n",
    ],
    ["`(() => task(ctx, work))()`", "(() => task(ctx, work))()\n"],
    ["`(function () { task(ctx, work) })()`", "(function () { task(ctx, work) })()\n"],
    [
      "`new K()` at the top level with `class K { constructor() { task(ctx, work) } }`",
      "class K { constructor() { task(ctx, work) } }\nnew K()\n",
    ],
    [
      "`o.v` read at the top level with `const o = { get v() { task(ctx, work); return 1 } }`",
      "const o = { get v() { task(ctx, work); return 1 } }\no.v\n",
    ],
    ["`f()` at the top level with `function f(x = task(ctx, work)) {}`", "function f(x = task(ctx, work)) {}\nf()\n"],
  ];
  for (const [name, body] of FORMS) {
    test(
      `${name} is one E1209 at the \`task\` call`,
      () => {
        const src = HEAD + body;
        const d = e1209(project("node", [shared(src)]));
        expect(d).toHaveLength(1);
        expect(d[0]?.path).toBe("modules/m/shared.ts");
        expect({ line: d[0]?.line, col: d[0]?.col }).toEqual(at(src, "task(ctx, work)"));
      },
      CHECK_CASE_BOUND,
    );
  }

  test(
    "`go()` at the top level with `go` imported from `modules/m/go.ts` that calls `task` is one E1209 at the call in `go.ts`",
    () => {
      const go = `${HEAD.replace("export const marker = 1\n", "")}export function go() { task(ctx, work) }\n`;
      const d = e1209(
        project("node", [
          shared("import { go } from './go.ts'\nexport const marker = 1\ngo()\n"),
          file("modules/m/go.ts", go),
        ]),
      );
      expect(d).toHaveLength(1);
      expect(d[0]?.path).toBe("modules/m/go.ts");
      expect({ line: d[0]?.line, col: d[0]?.col }).toEqual(at(go, "task(ctx, work)"));
    },
    CHECK_CASE_BOUND,
  );

  test(
    "`await import('./starts.ts')` at the top level with `starts.ts` calling `task` at its top level is one E1209 at the call in `starts.ts`",
    () => {
      const starts = `${HEAD.replace("export const marker = 1\n", "")}task(ctx, work)\n`;
      const d = e1209(
        project("node", [
          shared("export const marker = 1\nawait import('./starts.ts')\n"),
          file("modules/m/starts.ts", starts),
        ]),
      );
      expect(d).toHaveLength(1);
      expect(d[0]?.path).toBe("modules/m/starts.ts");
      expect({ line: d[0]?.line, col: d[0]?.col }).toEqual(at(starts, "task(ctx, work)"));
    },
    CHECK_CASE_BOUND,
  );

  test(
    "`export function later() { task(ctx, work) }` never called at the top level is none",
    () => {
      expect(e1209(project("node", [shared(`${HEAD}export function later() { task(ctx, work) }\n`)]))).toEqual([]);
    },
    CHECK_CASE_BOUND,
  );

  test(
    "a call through a parameter, and through an object's property, cannot be resolved to one declaration: none at check",
    () => {
      const viaParameter = `${HEAD}function start() { task(ctx, work) }\nfunction call(f: () => void) { f() }\ncall(start)\n`;
      const viaProperty = `${HEAD}const o = { start() { task(ctx, work) } }\no.start()\n`;
      for (const src of [viaParameter, viaProperty]) expect(e1209(project("node", [shared(src)])), src).toEqual([]);
    },
    CHECK_CASE_BOUND,
  );

  test(
    "for any generated form, the same file imported only from a component `modules/m/Page.tsx` of a browser page is none",
    () => {
      fc.assert(
        fc.property(fc.constantFrom(...FORMS), ([, body]) => {
          const files: Files = [
            topologyOf({ web: { modules: ["m"], adapter: "node" } }),
            manifestFile({ id: "m" }),
            file(
              "modules/m/Page.tsx",
              "import { marker } from './shared.ts'\nexport default function Page() { return <p>{marker}</p> }\n",
            ),
            shared(HEAD + body),
          ];
          expect(e1209(files), body).toEqual([]);
        }),
        { seed: SEED, numRuns: FORMS.length },
      );
    },
    CHECK_CASE_BOUND,
  );
});

describe("k.task At evaluation: a client deployable's `routes.ts`", () => {
  const TOP = `${HEAD}task(ctx, work)\n`;

  test(
    "a `client` deployable's `routes.ts` importing by value a file whose top level calls `task(ctx, work)` is one E1209 at the call",
    () => {
      const d = e1209(project("client", [shared(TOP)]));
      expect(d).toHaveLength(1);
      expect(d[0]?.path).toBe("modules/m/shared.ts");
      expect({ line: d[0]?.line, col: d[0]?.col }).toEqual(at(TOP, "task(ctx, work)"));
    },
    CHECK_CASE_BOUND,
  );

  test(
    "the same call in the file that calls `mount` is none",
    () => {
      const entry = `import { mount } from '@keel/runtime-dom'\n${TOP}declare const App: () => Node\ndeclare const root: Element\nmount(App, root, { ctx })\n`;
      const files: Files = [
        topologyOf({ web: { modules: ["m"], adapter: "client" } }),
        manifestFile({ id: "m" }),
        file("modules/m/main.ts", entry),
      ];
      expect(e1209(files)).toEqual([]);
    },
    CHECK_CASE_BOUND,
  );

  test(
    "for any target and any generated import shape and depth, a top-level `task` reached by value from `routes.ts` is one E1209 at the call, and none when only a component, not `routes.ts`, imports the chain",
    () => {
      fc.assert(
        fc.property(
          fc.constantFrom<Adapter>("node", "static", "client"),
          fc.array(fc.constantFrom("import", "reexport", "star"), { minLength: 0, maxLength: 4 }),
          (adapter, shapes) => {
            const names = ["shared", ...shapes.map((_, i) => `hop${String(i)}`), "leaf"];
            const chain: Files = names.slice(0, -1).map((n, i) => {
              const next = names[i + 1] ?? "leaf";
              const shape = i === 0 ? "reexport" : (shapes[i - 1] ?? "reexport");
              const body =
                shape === "import"
                  ? `import { marker } from './${next}.ts'\nexport { marker }\n`
                  : shape === "star"
                    ? `export * from './${next}.ts'\n`
                    : `export { marker } from './${next}.ts'\n`;
              return file(`modules/m/${n}.ts`, body);
            });
            const leaf = file("modules/m/leaf.ts", TOP);
            const d = e1209(project(adapter, [...chain, leaf]));
            expect(d, `${adapter} ${names.join(">")}`).toHaveLength(1);
            expect(d[0]?.path).toBe("modules/m/leaf.ts");
            expect({ line: d[0]?.line, col: d[0]?.col }).toEqual(at(TOP, "task(ctx, work)"));
            const page = file(
              "modules/m/Page.tsx",
              "import { marker } from './shared.ts'\nexport default function Page() { return <p>{marker}</p> }\n",
            );
            const browserOnly: Files = [
              topologyOf({ web: { modules: ["m"], adapter } }),
              manifestFile({ id: "m" }),
              page,
              ...chain,
              leaf,
            ];
            expect(e1209(browserOnly), `${adapter} ${names.join(">")} from a component only`).toEqual([]);
          },
        ),
        { seed: SEED, numRuns: 12 },
      );
    },
    CHECK_CASE_BOUND,
  );
});
