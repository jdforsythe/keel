// Spec: k.task, clause "The browser bundle of `@keel/reactive` holds no text `task where no page runs`; the server's 500 `diag` and the build's E1209 record hold the message."
// Seed 1337 (no generated inputs: one fixture, one build). Spawns the real binary over a temp project with `@keel/*` and `vite` linked, as dev-uncaught.test.ts does.
// Reading: "the browser bundle of `@keel/reactive`" is every `.js` file the built project holds under an `assets` directory (what a page loads); the fixture's page calls `task`, so the bundle holds the function.
// ASSUMPTION (spec silent): "throws E1209 with its code only" is the bundle holding `E1209` as text. The 500 `diag` half is asserted in packages/server/conformance/task-on-server.test.ts and the build's record half in task-e1209-run-time.test.ts.
import { spawnSync } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  realpathSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { testTime } from "@keel/tooling/test-time";
import { afterAll, beforeAll, expect, test } from "vitest";

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const BIN = join(REPO, "packages", "cli", "src", "bin.ts");
const SLOW = testTime(240_000);
const TEXT = "task where no page runs";

const PAGE = `import type { Ctx } from "@keel/ctx";
import { task } from "@keel/reactive";
import { Box, Text } from "@keel/ui";
export default function Page(_props: unknown, ctx: Ctx) {
  task(ctx, async (signal) => {
    await ctx.clock.after(1, signal);
  });
  return <Box as="main"><Text>tasked</Text></Box>;
}
`;

let fixture = "";
const write = (rel: string, content: string): void => {
  const file = join(fixture, rel);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, content);
};
const filesUnder = (dir: string): string[] =>
  readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? filesUnder(p) : [p];
  });

beforeAll(() => {
  fixture = realpathSync(mkdtempSync(join(tmpdir(), "keel-task-bundle-")));
  mkdirSync(join(fixture, "node_modules", "@keel"), { recursive: true });
  for (const p of readdirSync(join(REPO, "packages")))
    symlinkSync(join(REPO, "packages", p), join(fixture, "node_modules", "@keel", p));
  symlinkSync(join(REPO, "node_modules", "vite"), join(fixture, "node_modules", "vite"));
  mkdirSync(join(fixture, "node_modules", ".bin"), { recursive: true });
  symlinkSync("../vite/bin/vite.js", join(fixture, "node_modules", ".bin", "vite"));
  write("package.json", `${JSON.stringify({ name: "fx", private: true, type: "module" })}\n`);
  write(
    "topology.ts",
    'import { topology } from "@keel/server";\nexport default topology({ web: { modules: ["app"], adapter: "node" } });\n',
  );
  write(
    "vite.config.ts",
    'import keel from "@keel/compiler/vite";\nimport { defineConfig } from "vite";\nexport default defineConfig({ plugins: [keel()] });\n',
  );
  write(
    "tsconfig.json",
    JSON.stringify({
      compilerOptions: { jsx: "react-jsx", jsxImportSource: "@keel/runtime-dom", module: "esnext", target: "es2022" },
    }),
  );
  write(
    "modules/app/module.ts",
    'import { module } from "@keel/compiler";\nexport default module({ id: "app", deps: [], capabilities: ["clock"], public: { exports: [] } });\n',
  );
  write(
    "modules/app/app.contract.ts",
    'import { contract } from "@keel/router/contract";\nexport const app = contract("app", { "app.home": { path: "/" } });\n',
  );
  write("modules/app/Page.tsx", PAGE);
  write(
    "modules/app/routes.ts",
    'import { manifest } from "@keel/router";\nimport { app } from "./app.contract.ts";\nimport Page from "./Page.tsx";\nexport const routes = manifest(app, { "app.home": { component: Page } });\n',
  );
}, SLOW);
afterAll(() => rmSync(fixture, { recursive: true, force: true }));

test(
  "The browser bundle of `@keel/reactive` holds no text `task where no page runs`; it holds the code `E1209`",
  () => {
    const r = spawnSync(process.execPath, [BIN, "build"], {
      cwd: fixture,
      encoding: "utf8",
      env: { ...process.env, KEEL_AGENT: "1" },
    });
    expect(r.status, `${r.stdout}\n${r.stderr}`).toBe(0);
    const assets = filesUnder(join(fixture, "dist")).filter(
      (f) => f.endsWith(".js") && f.split(sep).includes("assets"),
    );
    expect(assets.length).toBeGreaterThan(0);
    const texts = assets.map((f) => readFileSync(f, "utf8"));
    for (const [i, t] of texts.entries()) expect(t, assets[i]).not.toContain(TEXT);
    expect(texts.some((t) => t.includes("E1209"))).toBe(true);
  },
  SLOW,
);
