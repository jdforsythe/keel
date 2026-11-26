// k.reactive Tasks, E1209's reach for a `task` at a module's top level (the review's question): a file only server-only
// files import is E1209 at the call; a file a client file also imports is none, so a top-level task there is refused
// neither by check nor (it runs as the server imports its modules, before `start` marks the process) at run time.
// The second case pins that open gap as the rule stands; it is not a rule to keep.
import { describe, expect, it } from "vitest";
import { check } from "../src/index.ts";

const MODULE = {
  path: "modules/m/module.ts",
  source:
    "import { module } from '@keel/compiler'\nexport default module({ id: 'm', deps: [], capabilities: [], public: { exports: [] } })\n",
};
const SHARED = {
  path: "modules/m/shared.ts",
  source:
    "import { scope, task } from '@keel/reactive'\nimport { createCtx } from '@keel/ctx'\nexport const shared = scope(() => task(createCtx({}), async () => {}))\n",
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

describe("E1209 for a task at a module's top level", () => {
  it("in a file only a server-only file imports: one E1209 at the call", () => {
    const d = e1209([MODULE, SHARED, LOAD]);
    expect(d.map((x) => `${x.path}:${String(x.line)}`)).toEqual(["modules/m/shared.ts:3"]);
  });

  it("in a file a client file also imports: none (the open gap: the server still evaluates it)", () => {
    expect(e1209([MODULE, SHARED, PAGE, LOAD])).toEqual([]);
  });
});
