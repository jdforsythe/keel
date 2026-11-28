// k.test-run Results (prose, no bullet to quote): "Each error outside any test's result, an unhandled error or rejection vitest reports or one `keel test` catches around the run, is one T0001 `uncaught: <first line>`, its string `code` before the line when it has one, its message clipped as k.check Diagnostics says."
// Seed n/a (no generated inputs). The real binary runs `keel test` (compact) over a temp project (OS tmpdir), as test-run-uncaught-t0001.test.ts does. The test drops a rejection through `drop(save())` with `function drop(_x: unknown): void {}` (which check passes: a promise given to other code is a sink); the rejection still reaches the run time's report, and in a test that is T0001.
// ASSUMPTION (spec silent): the clause is quoted as the sentence of k.test-run Results that states the T0001 rule; the file is located by the first app frame, so the record starts `T0001 test/launder.test.ts:`.
// The wait is a macrotask turn in the fixture (`setImmediate`), so the platform looks at the rejection before the test ends.
import { fixedTime, testTime } from "@keel/tooling/test-time";
import { spawnSync } from "node:child_process";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { makeProject, removeProject, root } from "./test-sim-project.ts";

const BIN = join(root, "packages", "cli", "src", "bin.ts");
const TEST_SOURCE = [
  'import { it } from "vitest";',
  "",
  "function drop(_x: unknown): void {}",
  'const save = (): Promise<void> => Promise.reject(new Error("laundered"));',
  "",
  'it("drops a rejection", async () => {',
  "  drop(save());",
  "  await new Promise((resolve) => setImmediate(resolve));",
  "});",
  "",
].join("\n");

const cleanEnv = (): Record<string, string> => {
  const env: Record<string, string> = {};
  for (const [k, v] of Object.entries(process.env)) {
    if (v === undefined || k.startsWith("VITEST") || k.startsWith("KEEL_")) continue;
    if (k === "NODE_OPTIONS" || k === "TEST" || k === "NODE_ENV") continue;
    env[k] = v;
  }
  return env;
};

let dir = "";
let status: number | null = null;
let out = "";
beforeAll(() => {
  dir = makeProject("laundered", { "test/launder.test.ts": TEST_SOURCE });
  const r = spawnSync(process.execPath, [BIN, "test", "--format=compact"], {
    cwd: dir,
    encoding: "utf8",
    env: cleanEnv(),
    timeout: testTime(150_000),
    killSignal: "SIGKILL",
  });
  status = r.status;
  out = r.stdout;
}, fixedTime(180_000));
afterAll(() => removeProject(dir));

describe("k.test-run Results: a laundered rejection in a test is one T0001", () => {
  it("`drop(save())` in a test, `save` rejecting `Error('laundered')`, is one `T0001 test/launder.test.ts:<line>:<col> uncaught: laundered` and the run fails", () => {
    const hits = out.split("\n").filter((l) => l.includes("uncaught: laundered"));
    expect(hits, out).toHaveLength(1);
    expect(hits[0]).toMatch(/^T0001 test\/launder\.test\.ts:\d+:\d+ uncaught: laundered$/);
    expect(status).not.toBe(0);
  });
});
