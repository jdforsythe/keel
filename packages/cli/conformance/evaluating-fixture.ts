// A temp app for conformance that runs the real `keel` binary over code it evaluates (not a test file). Public CLI only.
// The project lives under the OS tmpdir; `node_modules` links every `@keel/*` package and `vite`; the caller removes it.
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readdirSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const REPO = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
export const BIN = join(REPO, "packages", "cli", "src", "bin.ts");

export type Adapter = "node" | "static" | "client";

/** The env a child `keel` gets: no vitest variables, `KEEL_AGENT=1` for compact output. */
export const childEnv = (): Record<string, string> => {
  const env: Record<string, string> = {};
  for (const [k, v] of Object.entries(process.env)) {
    if (v === undefined || k.startsWith("VITEST") || k === "NODE_OPTIONS" || k === "TEST" || k === "PORT") continue;
    env[k] = v;
  }
  return { ...env, KEEL_AGENT: "1" };
};

/** A project with one module `id` (default `app`), one route `/` and `files` (paths under `modules/<id>/`) added over the defaults. */
export function makeFixture(adapter: Adapter, files: Readonly<Record<string, string>>, id = "app"): string {
  const fixture = realpathSync(mkdtempSync(join(tmpdir(), "keel-evaluating-")));
  const write = (rel: string, content: string): void => {
    const file = join(fixture, rel);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, content);
  };
  mkdirSync(join(fixture, "node_modules", "@keel"), { recursive: true });
  for (const p of readdirSync(join(REPO, "packages")))
    symlinkSync(join(REPO, "packages", p), join(fixture, "node_modules", "@keel", p));
  symlinkSync(join(REPO, "node_modules", "vite"), join(fixture, "node_modules", "vite"));
  mkdirSync(join(fixture, "node_modules", ".bin"), { recursive: true });
  symlinkSync("../vite/bin/vite.js", join(fixture, "node_modules", ".bin", "vite"));
  write("package.json", `${JSON.stringify({ name: "fx", private: true, type: "module" })}\n`);
  write(
    "topology.ts",
    `import { topology } from "@keel/server";\nexport default topology({ web: { modules: ["${id}"], adapter: "${adapter}" } });\n`,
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
    `modules/${id}/module.ts`,
    `import { module } from "@keel/compiler";\nexport default module({ id: "${id}", deps: [], capabilities: [], public: { exports: [] } });\n`,
  );
  write(
    `modules/${id}/app.contract.ts`,
    `import { contract } from "@keel/router/contract";\nexport const app = contract("${id}", { "${id}.home": { path: "/" } });\n`,
  );
  write(
    `modules/${id}/Home.tsx`,
    'import { Text } from "@keel/ui";\nexport default function Home() {\n  return Text({ children: "home" });\n}\n',
  );
  write(
    `modules/${id}/routes.ts`,
    `import { manifest } from "@keel/router";\nimport { app } from "./app.contract.ts";\nimport Page from "./Home.tsx";\nexport const routes = manifest(app, { "${id}.home": { component: Page } });\n`,
  );
  for (const [rel, content] of Object.entries(files)) write(`modules/${id}/${rel}`, content);
  return fixture;
}

export const removeFixture = (dir: string): void => rmSync(dir, { recursive: true, force: true });

export const keel = (dir: string, ...args: string[]) =>
  spawnSync(process.execPath, [BIN, ...args], { cwd: dir, encoding: "utf8", env: childEnv() });

export const lines = (text: string): string[] => text.split("\n").filter((l) => l.trim() !== "");
