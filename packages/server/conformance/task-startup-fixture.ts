// A `keel build` fixture whose module `boot` starts a task at its top level only when FX_TASK=start (not a test file). Pattern of leave-process-fixture.ts.
// The call is reached through a parameter, so `keel check` follows none (k.task At evaluation); the environment is read in an `unsafe` range.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { REPO, childOutput } from "./topology-build-fixture.ts";

export const MARKER = "work-ran-marker";

const FILES: Record<string, string> = {
  "unsafe/startsTask.ts": `function unsafe<T>(reason: string, fn: () => T): T {
  return fn();
}
export const startsTask = unsafe("the fixture decides from its environment whether it starts a task", () => process.env.FX_TASK === "start");
`,
  "boot.ts": `import { createCtx } from "@keel/ctx";
import "@keel/ctx/sim";
import { task } from "@keel/reactive";
import { startsTask } from "./unsafe/startsTask.ts";
const ctx = createCtx({ mode: "sim", seed: 1 });
const work = async (): Promise<void> => {
  console.log(${JSON.stringify(MARKER)});
};
function start(): void {
  task(ctx, work);
}
function call(f: () => void): void {
  f();
}
if (startsTask) call(start);
`,
  "Home.tsx": `import { Text } from "@keel/ui";
export default function Home() {
  return Text({ children: "home" });
}
`,
  "app.contract.ts": `import { contract } from "@keel/router/contract";
export const app = contract("app", { "app.home": { path: "/" } });
`,
  "routes.ts": `import { manifest } from "@keel/router";
import { app } from "./app.contract.ts";
import "./boot.ts";
import Home from "./Home.tsx";
export const routes = manifest(app, { "app.home": { component: Home } });
`,
};

function write(root: string, rel: string, content: string): void {
  const file = path.join(root, rel);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content);
}
function link(target: string, at: string): void {
  fs.mkdirSync(path.dirname(at), { recursive: true });
  fs.symlinkSync(target, at);
}

/** Builds the fixture with the real CLI and returns its root; the caller removes it. */
export function buildStartupFixture(): string {
  const fixture = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "keel-task-start-")));
  for (const p of ["compiler", "ctx", "reactive", "router", "runtime-dom", "schema", "store", "server", "ui"]) {
    link(path.join(REPO, "packages", p), path.join(fixture, "node_modules", "@keel", p));
  }
  link(
    path.join(REPO, "packages", "server", "node_modules", "@types", "node"),
    path.join(fixture, "node_modules", "@types", "node"),
  );
  link(path.join(REPO, "node_modules", "vite"), path.join(fixture, "node_modules", "vite"));
  link("../vite/bin/vite.js", path.join(fixture, "node_modules", ".bin", "vite"));
  write(fixture, "package.json", `${JSON.stringify({ name: "fx", private: true, type: "module" })}\n`);
  write(
    fixture,
    "topology.ts",
    'import { topology } from "@keel/server";\nexport default topology({ web: { modules: ["app"], adapter: "node" } });\n',
  );
  write(
    fixture,
    "vite.config.ts",
    'import keel from "@keel/compiler/vite";\nimport { defineConfig } from "vite";\nexport default defineConfig({ plugins: [keel()] });\n',
  );
  write(
    fixture,
    "tsconfig.json",
    JSON.stringify({
      compilerOptions: {
        jsx: "react-jsx",
        jsxImportSource: "@keel/runtime-dom",
        module: "esnext",
        target: "es2022",
        moduleResolution: "bundler",
      },
    }),
  );
  write(
    fixture,
    "modules/app/module.ts",
    'import { module } from "@keel/compiler";\nexport default module({ id: "app", deps: [], capabilities: [], public: { exports: [] } });\n',
  );
  for (const [rel, source] of Object.entries(FILES)) write(fixture, `modules/app/${rel}`, source);
  const r = spawnSync(process.execPath, [path.join(REPO, "packages", "cli", "src", "bin.ts"), "build"], {
    cwd: fixture,
    encoding: "utf8",
    env: { ...process.env, KEEL_AGENT: "1" },
  });
  if (r.status !== 0) throw new Error(`keel build failed (status ${String(r.status)}): ${childOutput(r)}`);
  return fixture;
}
