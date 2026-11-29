import os from "node:os";
import { ROOT_SANDBOX, strykerConfig } from "../../tooling/stryker.mjs";

const base = strykerConfig("check", 70);

export default {
  ...base,
  ...ROOT_SANDBOX,
  // A conformance file's project root written once beside it (`conformance/.tmp-*`, git-ignored) holds `node_modules`
  // links, which a sandbox copy leaves out: the sandbox starts without the folder, so its test writes it whole.
  ignorePatterns: [...ROOT_SANDBOX.ignorePatterns, "conformance/.tmp-*"],
  // `KEEL_MUTATE_CONCURRENCY` when set (the base config carries it), else half the cores: the vitest runner is CPU-bound.
  concurrency: base.concurrency ?? Math.max(1, Math.floor(os.cpus().length / 2)),
  // The mutated sources only (no type checker runs): by default Stryker puts `// @ts-nocheck` atop every `.ts` file of
  // the sandbox, and the fixture modules under `conformance/` are app code `check` reads, where that comment is E1757.
  disableTypeChecks: "src/**/*.ts",
  // The dry run runs every test file in one runner, past Stryker's default of 5 minutes for this suite.
  dryRunTimeoutMinutes: 20,
  vitest: { configFile: "vitest.mutate.config.ts" },
  mutate: [
    ...base.mutate,
    // Pure data table (explanation prose): string-literal mutants there are not behaviour and only
    // cost run time. KERNEL_RULES.ts is mutated again (backlog 0098).
    "!src/internal/EXPLANATIONS.ts",
  ],
};
