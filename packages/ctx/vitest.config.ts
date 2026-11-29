import { SIM_SETUP, keelConfig } from "@keel/tooling/vitest-config";
import { configDefaults } from "vitest/config";

// `conformance/sim-entry.test.ts` runs in a realm that never evaluated `@keel/ctx/sim` (k.sim Entry); every other file
// gets it first, as `keel test` gives an app's tests.
const SIM_ENTRY = "conformance/sim-entry.test.ts";

export default keelConfig(
  {
    test: {
      passWithNoTests: true,
      projects: [
        {
          extends: true,
          test: {
            name: "ctx",
            include: ["test/**/*.test.ts", "conformance/**/*.test.ts"],
            exclude: [...configDefaults.exclude, SIM_ENTRY],
            setupFiles: [SIM_SETUP],
          },
        },
        { extends: true, test: { name: "sim-entry", include: [SIM_ENTRY] } },
      ],
    },
  },
  { sim: false },
);
