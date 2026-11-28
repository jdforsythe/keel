// The test processes' environment (test-env-setup.ts): `CI` is not in it, so a `keel` command a test starts in a
// scratch project runs as on a developer's machine and writes its views (k.derived Frozen), under CI as on a laptop.
import { spawnSync } from "node:child_process";
import { expect, test, vi } from "vitest";
import { keelConfig } from "../vitest-config.ts";

test("every keelConfig run loads the setup file that removes `CI`", () => {
  const files = keelConfig().test?.setupFiles;
  expect(Array.isArray(files) && files.some((f) => f.endsWith("/test-env-setup.ts"))).toBe(true);
});

test("the setup file removes `CI` from the environment, and a process this test starts does not get it", async () => {
  process.env.CI = "true";
  vi.resetModules();
  await import("../test-env-setup.ts");
  expect(process.env.CI).toBeUndefined();
  const child = spawnSync(process.execPath, ["-p", "process.env.CI === undefined"], { encoding: "utf8" });
  expect(child.stdout.trim()).toBe("true");
});
