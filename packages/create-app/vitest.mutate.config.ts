import { QuickFirst } from "@keel/tooling/quick-first";
import { defineConfig, mergeConfig } from "vitest/config";
import base from "./vitest.config.ts";

// Vitest config used only by `pnpm mutate`: the package's own config less `conformance/`, whose files run the bin as a
// child process and import no `src` module, so they cover no mutant and only lengthen the dry run; test files run
// quick-first.
export default mergeConfig(
  base,
  defineConfig({ test: { exclude: ["conformance/**", "**/node_modules/**"], sequence: { sequencer: QuickFirst } } }),
);
