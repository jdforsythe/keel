// Seed 1337 (no generated input: a fixed fixture). k.e2e Files: in a library's folder `keel test --e2e` builds nothing
// of the folder and writes no `.keel/` artifact there (each `serve` builds its own host), so a following `keel check`
// finds no stale generated file (E1005). The run stops at the browser check (no `playwright-core` is linked), after the
// step that would have built the folder.
import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { testTime } from "@keel/tooling/test-time";
import { afterAll, expect, test } from "vitest";
import { cleanup, diags, keel, materialize } from "../conformance/compat-support.ts";

const SLOW = testTime(180_000);
const made: string[] = [];
afterAll(() => {
  for (const d of made) cleanup(d);
});

const NAME = "@acme/cards";

function own(): string {
  const dir = materialize({
    "package.json": `${JSON.stringify(
      {
        name: NAME,
        version: "0.1.0",
        type: "module",
        keel: "library",
        exports: { ".": { keel: "./src/index.ts", default: "./src/index.ts" } },
        files: ["module.ts", "src", ".keel/ledger.json"],
        peerDependencies: { "@keel/compiler": "*", "@keel/ui": "*" },
      },
      null,
      2,
    )}\n`,
    "module.ts":
      "import { module } from '@keel/compiler'\nexport default module({ id: 'cards', deps: [], capabilities: [], public: { exports: ['Card'] } })\n",
    "src/index.ts": "export { Card } from './Card.tsx'\n",
    "src/Card.tsx":
      "import { Box } from '@keel/ui'\n\n/** A card. */\nexport function Card(props: { id: string; title: string }) {\n  return <Box id={`${props.id}.box`}>{props.title}</Box>\n}\n",
    "test/Card.e2e.ts": 'import { expect, it } from "vitest";\nit("card", () => {\n  expect(1).toBe(1);\n});\n',
  });
  made.push(dir);
  return dir;
}

const artifacts = (dir: string): string[] =>
  existsSync(join(dir, ".keel")) ? readdirSync(join(dir, ".keel")).filter((n) => n.endsWith(".json")) : [];

test(
  "keel test --e2e in a library's folder writes no .keel/ artifact, and keel check after it reports no E1005",
  () => {
    const dir = own();
    const before = keel(dir, ["check"]);
    expect(before.records.filter((r) => r.kind === "diag" && String(r.code).startsWith("E"))).toEqual([]);
    const run = keel(dir, ["test", "--e2e"]);
    expect(diags(run, "E1734"), run.stdout?.slice(-1500)).toHaveLength(1);
    expect(artifacts(dir)).toEqual([]);
    expect(diags(keel(dir, ["check"]), "E1005")).toEqual([]);
  },
  SLOW,
);
