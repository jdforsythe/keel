// An evaluator's realm is marked no page and holds its stray rejections (k.task Where it runs, k.process Stray
// rejections): a `task` at a routes file's top level is E1209 at the call, and a rejection no code handled is one E1577
// at its source line, its form and no thrown text.
import fs from "node:fs";
import path from "node:path";
import { fixedTime } from "@keel/tooling/test-time";
import { tempDir } from "@keel/tooling/test-tmp";
import { afterEach, beforeEach, expect, it } from "vitest";
import { evaluateProject } from "../src/internal/evaluateProject.ts";

const packages = path.dirname(fs.realpathSync(path.join(import.meta.dirname, "..", "node_modules", "@keel", "schema")));
let root = "";
const write = (rel: string, text: string): void => {
  const file = path.join(root, rel);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
};
const CONTRACT =
  'import { contract } from "@keel/router/contract";\nexport const app = contract("app", { "app.home": { path: "/" } });\n';
const ROUTES =
  'import { manifest } from "@keel/router";\nimport { app } from "./app.contract.ts";\nimport "./boot.ts";\nconst Page = () => null;\nexport const routes = manifest(app, { "app.home": { component: Page } });\n';
beforeEach(() => {
  root = tempDir(".tmp-strays-", import.meta.dirname);
  fs.mkdirSync(path.join(root, "node_modules", "@keel"), { recursive: true });
  for (const p of fs.readdirSync(packages))
    if (fs.existsSync(path.join(packages, p, "package.json")))
      fs.symlinkSync(path.join(packages, p), path.join(root, "node_modules", "@keel", p));
  write("modules/app/app.contract.ts", CONTRACT);
  write("modules/app/routes.ts", ROUTES);
});
afterEach(() => {
  fs.rmSync(root, { recursive: true, force: true });
});

it(
  "a rejection the evaluation leaves is one E1577 at its source line with no thrown text",
  { timeout: fixedTime(30000) },
  async () => {
    write(
      "modules/app/boot.ts",
      'function drop(_x: unknown): void {}\nconst save = async (): Promise<void> => {\n  AbortSignal.abort(new Error("sekrit")).throwIfAborted();\n};\ndrop(save());\n',
    );
    const r = await evaluateProject({
      root,
      tokensFile: undefined,
      routesFiles: ["modules/app/routes.ts"],
      usages: [],
    });
    const strays = r.problems.filter((p) => p.startsWith("E1577 "));
    expect(strays).toHaveLength(1);
    expect(strays[0]).toMatch(
      /^E1577 modules\/app\/boot\.ts:3:\d+ uncaught rejection in work of route -: Error #[0-9a-f]{8}$/,
    );
    expect(r.problems.join("\n")).not.toContain("sekrit");
  },
);

it("a task at a module's top level is E1209 at the call", { timeout: fixedTime(30000) }, async () => {
  write(
    "modules/app/boot.ts",
    'import "@keel/ctx/sim";\nimport { createCtx } from "@keel/ctx";\nimport { task } from "@keel/reactive";\nconst run = (t: typeof task): void => {\n  t(createCtx({ mode: "sim", seed: 1 }), async () => {\n    globalThis.ran = true;\n  });\n};\nrun(task);\n',
  );
  const r = await evaluateProject({
    root,
    tokensFile: undefined,
    routesFiles: ["modules/app/routes.ts"],
    usages: [],
  });
  const refused = r.problems.filter((p) => p.startsWith("E1209 "));
  expect(refused, r.problems.join("\n")).toHaveLength(1);
  expect(refused[0]).toMatch(/^E1209 modules\/app\/boot\.ts:5:\d+ task where no page runs/);
});
