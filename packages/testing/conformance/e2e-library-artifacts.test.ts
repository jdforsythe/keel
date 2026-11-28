// @vitest-environment node
// Spec: k.e2e, clause "`keel test --e2e` in a library's folder writes no `.keel/` artifact there, and `keel check` after it reports no E1005."
// Seed: n/a (no generated input). Method: as e2e-library.test.ts: the library folder of e2e-library-support.ts (`src/Card.ts`, the clause
// above's `devDependencies`) with one e2e file that serves `src/Card.ts`, run under the real `keel test --e2e`; then `keel check` in it.
// "Writes no `.keel/` artifact" is judged on what the run adds or changes: every file under `.keel/` after the run, with its bytes, equals
// what was there before it (a file the library ships there is not the run's). The e2e test passing shows the run served the page.
// The case needs Chromium (e2e-support.ts); it does not skip.
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { library } from "./e2e-library-support.ts";
import { type Run, cleanup, keel, keelE2e, outcome, project, reasons, suite } from "./e2e-support.ts";
import { fixedTime } from "@keel/tooling/test-time";

const served = suite(
  ["import { serve } from '@keel/testing/e2e'"],
  [
    {
      title: "a library page is served",
      body: `const app = await serve({ page: 'src/Card.ts', props: { id: 'card', title: 'Hi' } })
const page = await app.open('/')
expect((await page.find('card.title')).text).toBe('Hi')
await app.dispose()`,
    },
  ],
);

/** Every file under `dir/.keel`, by its path relative to `.keel`, with its text; empty when the folder is absent. */
function keelFiles(dir: string): Record<string, string> {
  const out: Record<string, string> = {};
  const walk = (rel: string): void => {
    const abs = join(dir, ".keel", rel);
    for (const name of readdirSync(abs).sort()) {
      const path = rel === "" ? name : `${rel}/${name}`;
      if (statSync(join(abs, name)).isDirectory()) walk(path);
      else out[path] = readFileSync(join(abs, name), "utf8");
    }
  };
  if (existsSync(join(dir, ".keel"))) walk("");
  return out;
}

const FILE = "test/card.e2e.ts";
let dir = "";
let before: Record<string, string> = {};
let after: Record<string, string> = {};
let e2e: Run | undefined;
let check: Run | undefined;

beforeAll(() => {
  dir = project({ ...library(undefined), [FILE]: served.source });
  before = keelFiles(dir);
  e2e = keelE2e(dir);
  after = keelFiles(dir);
  check = keel(dir, ["check"]);
}, fixedTime(3_000_000));
afterAll(cleanup);

describe("k.e2e libraries", () => {
  it("`keel test --e2e` in a library's folder writes no `.keel/` artifact there, and `keel check` after it reports no E1005.", () => {
    const line = served.lines["a library page is served"];
    expect(outcome(dir, FILE, line ?? 0), reasons(e2e)).toBe("passed");
    expect(after).toStrictEqual(before);
    expect(check?.status, "keel check ran to its end").not.toBeNull();
    const text = `${check?.stdout ?? ""}${check?.stderr ?? ""}`;
    expect(text).not.toMatch(/\bE1005\b/);
  });
});
