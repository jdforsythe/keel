// k.reactive Tasks, E1209's reach: a `task` call in a file that runs only on a server is E1209 wherever it is; one
// that runs as its module evaluates (a module's top level, or a callback a top-level call runs at once) in any file a
// server entry reaches is E1209 too, at the call, with the shared file's message; a file only a browser reaches, or
// one reached only through a type import, is none. Seed 1337.
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { check } from "../src/index.ts";

const MODULE = {
  path: "modules/m/module.ts",
  source:
    "import { module } from '@keel/compiler'\nexport default module({ id: 'm', deps: [], capabilities: [], public: { exports: [] } })\n",
};
const TOP = "import { scope, task } from '@keel/reactive'\nimport { createCtx } from '@keel/ctx'\n";
const SHARED = {
  path: "modules/m/shared.ts",
  source: `${TOP}export const shared = scope(() => task(createCtx({}), async () => {}))\n`,
};
const PAGE = {
  path: "modules/m/Page.tsx",
  source: "import { shared } from './shared.ts'\nexport default function Page() { void shared; return null }\n",
};
const LOAD = {
  path: "modules/m/load.server.ts",
  source: "import { shared } from './shared.ts'\nexport const load = () => shared\n",
};
const e1209 = (files: { path: string; source: string }[]) =>
  check(files, {}).diagnostics.filter((d) => d.code === "E1209");
const SHARED_MSG =
  "task at a module's top level in a file a server also evaluates: start it in the component or handler whose scope owns it";

describe("E1209 for a task at a module's top level", () => {
  it("in a file only a server-only file imports: one E1209 at the call", () => {
    const d = e1209([MODULE, SHARED, LOAD]);
    expect(d.map((x) => `${x.path}:${String(x.line)}`)).toEqual(["modules/m/shared.ts:3"]);
  });

  it("in a file a client file also imports: one E1209 at the call, the file is also evaluated on a server", () => {
    const d = e1209([MODULE, SHARED, PAGE, LOAD]);
    expect(d.map((x) => `${x.path}:${String(x.line)}:${String(x.col)}`)).toEqual(["modules/m/shared.ts:3:35"]);
    expect(d[0]?.message).toBe(SHARED_MSG);
  });

  it("a task inside a function a shared file exports (a component's body) is none: it runs when its owner calls it", () => {
    const comp = {
      path: "modules/m/Work.ts",
      source: `${TOP}export function start() { task(createCtx({}), async () => {}) }\n`,
    };
    const load = {
      path: "modules/m/load.server.ts",
      source: "import { start } from './Work.ts'\nexport const go = start\n",
    };
    const page = {
      path: "modules/m/Page.tsx",
      source: "import { start } from './Work.ts'\nexport default function Page() { start(); return null }\n",
    };
    expect(e1209([MODULE, comp, load, page])).toEqual([]);
  });
});

/** How the file holding a top-level task is reached. */
type Reach = "server-only" | "browser-only" | "shared" | "transitive-server" | "type-only";
const reach = fc.constantFrom<Reach>("server-only", "browser-only", "shared", "transitive-server", "type-only");

describe("E1209 over import graphs", () => {
  it("property: a module-evaluated task is E1209 exactly when a server entry reaches its file by value", () => {
    fc.assert(
      fc.property(reach, fc.integer({ min: 1, max: 3 }), (how, depth) => {
        // A chain of `depth` files ending in the one holding the task; `head` imports the first.
        const files = [MODULE];
        const names = Array.from({ length: depth }, (_, i) => `c${String(i)}`);
        names.forEach((n, i) => {
          const next = names[i + 1];
          const source =
            next === undefined
              ? `${TOP}export const ${n} = scope(() => task(createCtx({}), async () => {}))\n`
              : `import { ${next} } from './${next}.ts'\nexport const ${n} = ${next}\n`;
          files.push({ path: `modules/m/${n}.ts`, source });
        });
        const first = names[0] ?? "c0";
        const value = `import { ${first} } from './${first}.ts'\n`;
        const typeOnly = `import type { ${first} } from './${first}.ts'\n`;
        if (how === "server-only" || how === "shared")
          files.push({ path: "modules/m/load.server.ts", source: `${value}export const load = () => ${first}\n` });
        if (how === "browser-only" || how === "shared")
          files.push({
            path: "modules/m/Page.tsx",
            source: `${value}export default function Page() { void ${first}; return null }\n`,
          });
        if (how === "transitive-server") {
          files.push({ path: "modules/m/hop.ts", source: `${value}export const hop = ${first}\n` });
          files.push({
            path: "modules/m/load.server.ts",
            source: "import { hop } from './hop.ts'\nexport const load = () => hop\n",
          });
          files.push({
            path: "modules/m/Page.tsx",
            source: "import { hop } from './hop.ts'\nexport default function Page() { void hop; return null }\n",
          });
        }
        if (how === "type-only")
          files.push({
            path: "modules/m/load.server.ts",
            source: `${typeOnly}export const load = (x: typeof ${first}) => x\n`,
          });
        const d = e1209(files);
        const want = how === "browser-only" || how === "type-only" ? 0 : 1;
        expect(d, how).toHaveLength(want);
        if (want === 1) expect(d[0]?.path).toBe(`modules/m/${names[depth - 1] ?? "c0"}.ts`);
      }),
      { seed: 1337, numRuns: 30 },
    );
  });
});
