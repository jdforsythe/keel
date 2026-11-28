// @vitest-environment node
// `build(project)` of `@keel/testing/e2e` builds a copy the test edited as a developer's build does (k.derived Frozen):
// a run under `CI`, or a frozen `keel test --e2e` (`KEEL_FROZEN=1`), does not make that build frozen. The project's
// `@keel/cli` is a stub whose `bin.js` records the environment it was started with. No generated input (seed not used).
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tempDir } from "@keel/tooling/test-tmp";
import { afterEach, expect, test } from "vitest";
import { build } from "../src/e2e/build.ts";

const NAMES = ["CI", "KEEL_FROZEN", "KEEL_E2E"] as const;
const saved = new Map(NAMES.map((k) => [k, process.env[k]]));
afterEach(() => {
  for (const [k, v] of saved) {
    if (v === undefined) Reflect.deleteProperty(process.env, k);
    else process.env[k] = v;
  }
});

test("a build under `CI=true` and `KEEL_FROZEN=1` starts `keel build` with neither name", async () => {
  const dir = tempDir("keel-e2e-build-env-");
  const cli = join(dir, "node_modules", "@keel", "cli");
  mkdirSync(cli, { recursive: true });
  writeFileSync(join(dir, "package.json"), '{"name":"fx","private":true,"type":"module"}\n');
  writeFileSync(join(cli, "package.json"), '{"name":"@keel/cli","type":"module","main":"index.js"}\n');
  writeFileSync(join(cli, "index.js"), "export {};\n");
  writeFileSync(
    join(cli, "bin.js"),
    "import { writeFileSync } from 'node:fs';\n" +
      "writeFileSync('env.json', JSON.stringify({ args: process.argv.slice(2), ci: process.env.CI ?? null, frozen: process.env.KEEL_FROZEN ?? null }));\n",
  );
  process.env.CI = "true";
  process.env.KEEL_FROZEN = "1";
  process.env.KEEL_E2E = "1";
  await build(dir);
  expect(JSON.parse(readFileSync(join(dir, "env.json"), "utf8"))).toEqual({
    args: ["build", "--format=compact"],
    ci: null,
    frozen: null,
  });
});
