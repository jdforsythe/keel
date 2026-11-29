import { ROOT_SANDBOX, strykerConfig } from "../../tooling/stryker.mjs";

// ROOT_SANDBOX puts the sandbox where the package sits, so a path through the repository root ends where it does from
// the package. `disableTypeChecks` names the mutated sources only (no type checker runs).
export default {
  ...strykerConfig("create-app", 70),
  ...ROOT_SANDBOX,
  disableTypeChecks: "src/**/*.ts",
  vitest: { configFile: "vitest.mutate.config.ts" },
};
