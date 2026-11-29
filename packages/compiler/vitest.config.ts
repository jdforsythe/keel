import { SIM_SETUP, keelConfig } from "@keel/tooling/vitest-config";
import { configDefaults } from "vitest/config";

// `conformance/boundary-stubs.test.ts` runs a browser build's script in its own realm as a page would, so that realm
// holds no `@keel/schema` of its own (k.realm One copy) and never evaluated `@keel/ctx/sim`; every other file gets it
// first, as `keel test` gives an app's tests (k.sim Entry).
const PAGE_REALM = "conformance/boundary-stubs.test.ts";

export default keelConfig(
  {
    test: {
      passWithNoTests: true,
      projects: [
        {
          extends: true,
          test: {
            name: "compiler",
            include: ["test/**/*.test.ts", "conformance/**/*.test.ts"],
            exclude: [...configDefaults.exclude, PAGE_REALM],
            setupFiles: [SIM_SETUP],
          },
        },
        { extends: true, test: { name: "page-realm", include: [PAGE_REALM] } },
      ],
    },
  },
  { sim: false },
);
