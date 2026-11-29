// Spec: k.sim, clause "A browser bundle of a module that imports `createCtx` from `@keel/ctx` and calls `createCtx({})` is at least 1,000 bytes smaller, minified, than the same module with `import '@keel/ctx/sim'` added, and a built app's client entry does not import `@keel/ctx/sim`."
// Seed 1337 (no random inputs). The second half, a built app's client entry, is asserted in packages/cli/conformance/sim-entry-client-bundle.test.ts, where the built app is.
// ASSUMPTION (spec silent): the bundle is esbuild's, `bundle`, `platform: 'browser'`, `minify`, nothing external, `format: 'esm'`; "bytes" are the output file's byte length.
import path from "node:path";
import { fileURLToPath } from "node:url";
import { testTime } from "@keel/tooling/test-time";
import { build } from "esbuild";
import { describe, expect, test } from "vitest";

const pkgs = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const bytes = async (contents: string): Promise<number> => {
  const r = await build({
    stdin: { contents, resolveDir: path.join(pkgs, "ctx"), loader: "ts" },
    absWorkingDir: path.resolve(pkgs, ".."),
    bundle: true,
    platform: "browser",
    format: "esm",
    minify: true,
    write: false,
    logLevel: "silent",
    external: [],
  });
  expect(r.errors).toEqual([]);
  return r.outputFiles.reduce((n, f) => n + f.contents.byteLength, 0);
};
const APP = "import { createCtx } from '@keel/ctx'\nconsole.log(createCtx({}))\n";

describe("k.sim Entry: a browser bundle carries no simulation", () => {
  test(
    "A browser bundle of a module that imports `createCtx` from `@keel/ctx` and calls `createCtx({})` is at least 1,000 bytes smaller, minified, than the same module with `import '@keel/ctx/sim'` added",
    async () => {
      const without = await bytes(APP);
      const withSim = await bytes(`import '@keel/ctx/sim'\n${APP}`);
      expect(withSim - without).toBeGreaterThanOrEqual(1000);
    },
    testTime(60_000),
  );
});
