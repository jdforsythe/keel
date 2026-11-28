// Spec: k.task, clause "With `work` a counter of calls whose promise rejects with `Error('sekrit')`, a top-level `task(ctx, work)` reached at run time only through a parameter (no E1209 at check) calls `work` zero times in `keel build` for a `node`, a `static` and a `client` deployable and in `keel dev` before its first request; each command exits 1 with one E1209 record on stdout naming the module, with no stack, and neither `sekrit` nor `Error:` appears in its output."
// Seed 1337 (no generated inputs: the clause names its targets). Spawns the real binary over a temp project with `@keel/*` and `vite` linked, as dev-uncaught.test.ts does; every child is waited on to its exit and the `keel dev` child's process group is killed in a `finally`.
// The module `modules/app/boot.ts` starts a task at its top level through a parameter, so `keel check` follows no call to it (k.task At evaluation): its work prints `work-ran-marker` and rejects with `Error('sekrit')`, raised by `AbortSignal.abort(e).throwIfAborted()` in its `async` body, since `throw` and `Promise.reject` are E1451 (k.errors Rules).
// ASSUMPTION (spec silent): "one E1209 record" is one output line holding `E1209`, "naming the module" is that line holding `boot.ts`, and "no stack" is no line of the form `    at ...`.
// ASSUMPTION (spec silent): `keel dev` evaluates the server side's app modules at its start, so the process exits without a request; a dev that waits for a first request fails this case by running past its time bound.
// ASSUMPTION (spec silent): the clause's `work` counter is the marker on stdout; "calls `work` zero times" is no `work-ran-marker` in either stream.
// The record is the command's diagnostic in its format on stdout, beside its other records (docs/OUTPUT.md): the compact line `E1209 <path>:<line>:<col> <message>` or, under `--format=json`, a `diag` line. The build's E1209 record holds the message `task where no page runs: await it, enqueue a job, use a runner, or start it in a page`; the bundle half and the 500 diag half of the `task where no page runs` clause are asserted in task-bundle-text.test.ts and packages/server/conformance/task-on-server.test.ts.
import { type ChildProcess, spawn, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readdirSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import net from "node:net";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { testTime } from "@keel/tooling/test-time";
import { afterAll, beforeAll, describe, expect, test } from "vitest";

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const BIN = join(REPO, "packages", "cli", "src", "bin.ts");
const SLOW = testTime(240_000);
const MARKER = "work-ran-marker";
const SECRET = "sekrit";
const MESSAGE = "task where no page runs: await it, enqueue a job, use a runner, or start it in a page";

const BOOT = `import { createCtx } from "@keel/ctx";
import "@keel/ctx/sim";
import { task } from "@keel/reactive";
const ctx = createCtx({ mode: "sim", seed: 1 });
const work = async (): Promise<void> => {
  console.log(${JSON.stringify(MARKER)});
  AbortSignal.abort(new Error(${JSON.stringify(SECRET)})).throwIfAborted();
};
function start(): void {
  task(ctx, work);
}
function call(f: () => void): void {
  f();
}
call(start);
`;
const ROUTES = `import { manifest } from "@keel/router";
import { app } from "./app.contract.ts";
import "./boot.ts";
import Page from "./Home.tsx";
export const routes = manifest(app, { "app.home": { component: Page } });
`;

let fixture = "";
const write = (rel: string, content: string): void => {
  const file = join(fixture, rel);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, content);
};
const childEnv = (): Record<string, string> => {
  const env: Record<string, string> = {};
  for (const [k, v] of Object.entries(process.env)) {
    if (v === undefined || k.startsWith("VITEST") || k === "NODE_OPTIONS" || k === "TEST" || k === "PORT") continue;
    env[k] = v;
  }
  return { ...env, KEEL_AGENT: "1" };
};
const topology = (adapter: "node" | "static" | "client"): void =>
  write(
    "topology.ts",
    `import { topology } from "@keel/server";\nexport default topology({ web: { modules: ["app"], adapter: "${adapter}" } });\n`,
  );

beforeAll(() => {
  fixture = realpathSync(mkdtempSync(join(tmpdir(), "keel-task-e1209-")));
  mkdirSync(join(fixture, "node_modules", "@keel"), { recursive: true });
  for (const p of readdirSync(join(REPO, "packages")))
    symlinkSync(join(REPO, "packages", p), join(fixture, "node_modules", "@keel", p));
  symlinkSync(join(REPO, "node_modules", "vite"), join(fixture, "node_modules", "vite"));
  mkdirSync(join(fixture, "node_modules", ".bin"), { recursive: true });
  symlinkSync("../vite/bin/vite.js", join(fixture, "node_modules", ".bin", "vite"));
  write("package.json", `${JSON.stringify({ name: "fx", private: true, type: "module" })}\n`);
  write(
    "vite.config.ts",
    'import keel from "@keel/compiler/vite";\nimport { defineConfig } from "vite";\nexport default defineConfig({ plugins: [keel()] });\n',
  );
  write(
    "index.html",
    '<!doctype html>\n<html lang="en">\n  <head>\n    <meta charset="utf-8" />\n    <title>fx</title>\n  </head>\n  <body>\n    <div id="app"></div>\n    <script type="module" src="/@keel/entry.ts"></script>\n  </body>\n</html>\n',
  );
  write(
    "tsconfig.json",
    JSON.stringify({
      compilerOptions: { jsx: "react-jsx", jsxImportSource: "@keel/runtime-dom", module: "esnext", target: "es2022" },
    }),
  );
  write(
    "modules/app/module.ts",
    'import { module } from "@keel/compiler";\nexport default module({ id: "app", deps: [], capabilities: [], public: { exports: [] } });\n',
  );
  write(
    "modules/app/app.contract.ts",
    'import { contract } from "@keel/router/contract";\nexport const app = contract("app", { "app.home": { path: "/" } });\n',
  );
  write("modules/app/boot.ts", BOOT);
  write(
    "modules/app/Home.tsx",
    'import { Text } from "@keel/ui";\nexport default function Home() {\n  return Text({ children: "home" });\n}\n',
  );
  write("modules/app/routes.ts", ROUTES);
}, SLOW);
afterAll(() => rmSync(fixture, { recursive: true, force: true }));

const lines = (text: string): string[] => text.split("\n").filter((l) => l.trim() !== "");
const expectRefused = (out: { status: number | null; stdout: string; stderr: string }, label: string): void => {
  expect(out.status, label).toBe(1);
  expect(
    lines(out.stderr).filter((l) => l.includes("E1209")),
    `${label}: no E1209 record on stderr`,
  ).toEqual([]);
  const records = lines(out.stdout).filter((l) => l.includes("E1209"));
  expect(
    records,
    `${label}: one E1209 record on stdout (status ${String(out.status)}; stderr ${out.stderr.replaceAll("\n", " | ").slice(0, 900)})`,
  ).toHaveLength(1);
  expect(records[0], label).toMatch(/^E1209 \S*boot\.ts:\d+:\d+ /);
  expect(records[0], label).toContain(MESSAGE);
  const all = `${out.stdout}\n${out.stderr}`;
  expect(
    lines(all).filter((l) => /^\s+at /.test(l)),
    `${label}: no stack`,
  ).toEqual([]);
  expect(all, label).not.toContain(SECRET);
  expect(all, label).not.toContain("Error:");
  expect(all, label).not.toContain(MARKER);
};

describe("k.task Where it runs: a top-level task reached through a parameter is refused at run time", () => {
  for (const adapter of ["node", "static", "client"] as const) {
    test(
      `\`keel build\` for a \`${adapter}\` deployable exits 1 with one E1209 record on stdout naming the module, with no stack, and the work is never called`,
      () => {
        topology(adapter);
        const r = spawnSync(process.execPath, [BIN, "build"], { cwd: fixture, encoding: "utf8", env: childEnv() });
        expectRefused(r, `build ${adapter}`);
      },
      SLOW,
    );
  }

  test(
    "`keel build --format=json` exits 1 with its one E1209 record a `diag` line on stdout with the command's other records, none on stderr",
    () => {
      topology("node");
      const r = spawnSync(process.execPath, [BIN, "build", "--format=json"], {
        cwd: fixture,
        encoding: "utf8",
        env: childEnv(),
      });
      expect(r.status).toBe(1);
      expect(lines(r.stderr).filter((l) => l.includes("E1209"))).toEqual([]);
      const parsed = lines(r.stdout).map((l): unknown => JSON.parse(l));
      const diags = parsed.filter((x) => typeof x === "object" && x !== null && Reflect.get(x, "code") === "E1209");
      expect(diags).toHaveLength(1);
      expect(Reflect.get(diags[0] ?? {}, "kind")).toBe("diag");
      expect(JSON.stringify(diags[0]), "the record names the module").toContain("boot.ts");
      expect(String(Reflect.get(diags[0] ?? {}, "message")), "the message, whole").toContain(MESSAGE);
      expect(JSON.stringify(parsed)).not.toContain(SECRET);
    },
    SLOW,
  );

  test(
    "`keel dev` exits 1 with one E1209 record on stdout naming the module, with no stack, before its first request, and the work is never called",
    async () => {
      topology("node");
      const port = await new Promise<number>((res, rej) => {
        const srv = net.createServer();
        srv.listen(0, () => {
          const a = srv.address();
          srv.close(() => (typeof a === "object" && a !== null ? res(a.port) : rej(new Error("no port"))));
        });
      });
      const child: ChildProcess = spawn(process.execPath, [BIN, "dev", "--port", String(port)], {
        cwd: fixture,
        env: childEnv(),
        stdio: ["ignore", "pipe", "pipe"],
        detached: true,
      });
      let stdout = "";
      let stderr = "";
      child.stdout?.on("data", (c: Buffer) => {
        stdout += c.toString();
      });
      child.stderr?.on("data", (c: Buffer) => {
        stderr += c.toString();
      });
      try {
        const status = await new Promise<number | null>((res) => child.once("exit", (code) => res(code)));
        expectRefused({ status, stdout, stderr }, "dev");
      } finally {
        if (child.pid !== undefined && child.exitCode === null) {
          try {
            process.kill(-child.pid, "SIGKILL");
          } catch {
            // already gone
          }
        }
      }
    },
    SLOW,
  );
});
