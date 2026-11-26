// k.reactive Tasks: a task started as a module evaluates never runs on the server. The built `server.mjs` marks the
// process a server (`@keel/server/internal/markServer`) before it imports any app module, so a top-level task in a
// module a page shares with the server throws E1209 at startup and its work is never called. The task sits in a plain
// npm package the shared module imports, which `keel check` does not read (its E1209 is the run time's to refuse).
// Seed: none (one fixed build). Each child listens on a port the OS just freed and is killed by its test.
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fixedTime } from "@keel/tooling/test-time";
import { afterAll, beforeAll, expect, test } from "vitest";
import { freePort } from "../conformance/leave-process-fixture.ts";
import { REPO, deployEnv } from "../conformance/topology-build-fixture.ts";

let fixture = "";
const write = (rel: string, content: string): void => {
  const file = path.join(fixture, rel);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content);
};
const link = (target: string, at: string): void => {
  fs.mkdirSync(path.dirname(at), { recursive: true });
  fs.symlinkSync(target, at);
};

beforeAll(() => {
  fixture = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "keel-top-task-")));
  for (const p of ["compiler", "ctx", "reactive", "router", "runtime-dom", "schema", "store", "server", "ui"])
    link(path.join(REPO, "packages", p), path.join(fixture, "node_modules", "@keel", p));
  link(
    path.join(REPO, "packages", "server", "node_modules", "@types", "node"),
    path.join(fixture, "node_modules", "@types", "node"),
  );
  link(path.join(REPO, "node_modules", "vite"), path.join(fixture, "node_modules", "vite"));
  link("../vite/bin/vite.js", path.join(fixture, "node_modules", ".bin", "vite"));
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
    "modules/app/module.ts",
    'import { module } from "@keel/compiler";\nexport default module({ id: "app", deps: [], capabilities: [], public: { exports: [] } });\n',
  );
  // A plain npm package that starts a task as it evaluates.
  write(
    "node_modules/top-task/package.json",
    JSON.stringify({ name: "top-task", version: "1.0.0", type: "module", main: "index.js", types: "index.d.ts" }),
  );
  write(
    "node_modules/top-task/index.js",
    'import { scope, task } from "@keel/reactive";\nimport { createCtx } from "@keel/ctx";\nexport const started = scope(() => task(createCtx({ mode: "sim" }), async () => { process.stdout.write("top-task-ran\\n"); }));\n',
  );
  write("node_modules/top-task/index.d.ts", "export declare const started: unknown;\n");
  write("modules/app/shared.ts", 'import { started } from "top-task";\nexport const shared = started;\n');
  write(
    "modules/app/Home.tsx",
    'import { Text } from "@keel/ui";\nimport { shared } from "./shared.ts";\nexport default function Home() {\n  void shared;\n  return Text({ children: "home" });\n}\n',
  );
  write(
    "modules/app/app.contract.ts",
    'import { contract } from "@keel/router/contract";\nexport const app = contract("app", { "app.home": { path: "/" } });\n',
  );
  write(
    "modules/app/routes.ts",
    'import { manifest } from "@keel/router";\nimport { app } from "./app.contract.ts";\nimport Home from "./Home.tsx";\nexport const routes = manifest(app, { "app.home": { component: Home } });\n',
  );
  const r = spawnSync(process.execPath, [path.join(REPO, "packages", "cli", "src", "bin.ts"), "build"], {
    cwd: fixture,
    encoding: "utf8",
    env: { ...process.env, KEEL_AGENT: "1" },
  });
  if (r.status !== 0) throw new Error(`keel build failed (status ${String(r.status)})\n${r.stdout}\n${r.stderr}`);
}, fixedTime(120_000));
afterAll(() => fs.rmSync(fixture, { recursive: true, force: true }));

test(
  "the built server.mjs refuses a shared module's top-level task with E1209 at startup, and its work never runs",
  async () => {
    const entry = fs.readFileSync(path.join(fixture, "dist", "web", "server.mjs"), "utf8");
    // The mark comes before the app's modules in the bundle.
    expect(entry.indexOf("top-task-ran")).toBeGreaterThan(-1);
    const port = await freePort();
    const child = spawn(process.execPath, [path.join(fixture, "dist", "web", "server.mjs")], {
      cwd: fixture,
      env: deployEnv({ PORT: String(port), KEEL_SECRET: "s".repeat(32) }),
      stdio: ["ignore", "pipe", "pipe"],
    });
    let out = "";
    child.stdout?.on("data", (d: Buffer) => {
      out += d.toString();
    });
    child.stderr?.on("data", (d: Buffer) => {
      out += d.toString();
    });
    const code = await new Promise<number | null>((resolve) => child.on("close", (c) => resolve(c)));
    expect(out).toContain("E1209");
    expect(out).not.toContain("top-task-ran");
    expect(code).not.toBe(0);
  },
  fixedTime(60_000),
);
