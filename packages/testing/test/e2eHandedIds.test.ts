// @vitest-environment node
// The ids `serve` knows for the project `keel test --e2e` runs in (k.derived Readers, k.e2e-page Verbs): the `ids.json`
// its build derived, handed over through `KEEL_E2E_IDS`, whether or not `.keel/ids.json` exists (a frozen build under
// `CI` writes none); a copy the test built itself is read from its own `.keel/ids.json`. No generated input.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tempDir } from "@keel/tooling/test-tmp";
import { afterEach, expect, test } from "vitest";
import { handedIds } from "../src/internal/e2e/handedIds.ts";
import { readProject } from "../src/internal/e2e/readProject.ts";

const saved = process.env.KEEL_E2E_IDS;
afterEach(() => {
  if (saved === undefined) Reflect.deleteProperty(process.env, "KEEL_E2E_IDS");
  else process.env.KEEL_E2E_IDS = saved;
});

const view = (ids: readonly string[]): string =>
  `${JSON.stringify({ data: Object.fromEntries(ids.map((id) => [id, { file: "modules/a/A.tsx" }])), hash: "h" })}\n`;

/** A project with a `topology.ts` and no `.keel/`, and a handed-over file naming `project` with `ids`. */
function setUp(ids: readonly string[], project?: string): string {
  const dir = tempDir("keel-e2e-handed-");
  writeFileSync(join(dir, "package.json"), '{"name":"fx","private":true,"type":"module"}\n');
  writeFileSync(
    join(dir, "topology.ts"),
    "import { topology } from '@keel/server'\nexport default topology({ web: { adapter: 'node', modules: ['a'] } })\n",
  );
  const run = tempDir("keel-e2e-run-");
  const file = join(run, "ids.json");
  writeFileSync(file, `${JSON.stringify({ project: project ?? dir, ids: view(ids) })}\n`);
  process.env.KEEL_E2E_IDS = file;
  return dir;
}

test("the run's own project knows the handed-over ids with no `.keel/ids.json`", () => {
  const dir = setUp(["a.list", "a.form"]);
  expect(readProject(dir).ids).toEqual(["a.form", "a.list"]);
  expect(readProject(dir).knows("a.form:title")).toBe(true);
  expect(readProject(join(dir, ".")).knows("a.list")).toBe(true);
});

test("another folder (a copy the test built) reads its own `.keel/ids.json`, not the handed-over ids", () => {
  const dir = setUp(["a.list"], "/nowhere/else");
  expect(handedIds(dir)).toBeUndefined();
  expect(readProject(dir).ids).toEqual([]);
  mkdirSync(join(dir, ".keel"));
  writeFileSync(join(dir, ".keel", "ids.json"), view(["a.own"]));
  expect(readProject(dir).ids).toEqual(["a.own"]);
});

test("outside such a run, or with a file that is no record, nothing is handed over", () => {
  const dir = setUp(["a.list"]);
  Reflect.deleteProperty(process.env, "KEEL_E2E_IDS");
  expect(handedIds(dir)).toBeUndefined();
  const run = tempDir("keel-e2e-run-");
  writeFileSync(join(run, "ids.json"), "not json");
  process.env.KEEL_E2E_IDS = join(run, "ids.json");
  expect(handedIds(dir)).toBeUndefined();
  writeFileSync(join(run, "ids.json"), JSON.stringify({ project: dir, ids: 1 }));
  expect(handedIds(dir)).toBeUndefined();
});
