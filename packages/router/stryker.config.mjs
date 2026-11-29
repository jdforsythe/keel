import { ROOT_SANDBOX, strykerConfig } from "../../tooling/stryker.mjs";

// ROOT_SANDBOX puts the sandbox where the package sits, so a test reaching a sibling package (`../../schema`) finds it.
// `disableTypeChecks` names the mutated sources only (no type checker runs).
export default { ...strykerConfig("router", 80), ...ROOT_SANDBOX, disableTypeChecks: "src/**/*.ts" };
