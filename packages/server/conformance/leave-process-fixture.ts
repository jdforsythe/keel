// A `keel build` fixture whose loaders end in uncaught errors, and a child-process driver for its `server.mjs` (not a test file).
// Pattern of topology-build-fixture.ts. Every child listens on a port the OS just freed, never a fixed one, and is killed by its test.
import { type ChildProcess, spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { REPO, childOutput, deployEnv } from "./topology-build-fixture.ts";

export const SEED = 1337;
/** The text a defect raised by the fixture carries; no record may hold it. The fixture raises defects, the one way app code fails (k.errors Defects). */
export const THROWN = "planted-thrown-text";
/** The message of the `Error` the fixture throws 30 ms after a 200 when `LEAVE_THROW` is `error`: it names a person. */
export const PLANTED_ERROR = "user jane@x.com failed";
/** What the fixture's own timers are called, spelled so the fixture's source is data here. */
const TIMER = ["set", "Timeout"].join("");

/** The `unsafe` call's sandbox: a function that runs its second argument; the rules lift the range of that argument. */
const LIFT = "function unsafe<T>(reason: string, fn: () => T): T {\n  return fn();\n}\n";

/** The fixture's files under `modules/app/`, path -> source: loaders in `*.server.ts` files, the timers and writes under `unsafe/`. */
const APP_FILES: Record<string, string> = {
  "Data.schema.ts": `import { s } from "@keel/schema";
export const Data = s.object({ title: s.string() });
`,
  "Home.tsx": `import { Text } from "@keel/ui";
export default function Home() {
  return Text({ children: "home" });
}
`,
  "unsafe/throwLater.ts": `import { defect } from "@keel/schema";
${LIFT}export const throwLater = (...delays: number[]): void =>
  unsafe("the fixture schedules an uncaught throw on purpose", () => {
    for (const ms of delays)
      ${TIMER}(() => {
        if (process.env.LEAVE_THROW === "error") AbortSignal.abort(new Error(${JSON.stringify(PLANTED_ERROR)})).throwIfAborted();
        defect(${JSON.stringify(THROWN)});
      }, ms);
  });
`,
  "unsafe/later.ts": `${LIFT}export const later = (ms: number, work: () => void): void =>
  unsafe("the fixture needs a timer that only fires its own callback", () => {
    ${TIMER}(work, ms);
  });
`,
  "unsafe/announce.ts": `${LIFT}export const announce = (text: string): void =>
  unsafe("the fixture writes to the process's stdout one given string only", () => {
    process.stdout.write(text);
  });
`,
  "unsafe/rejectLater.ts": `import { defect } from "@keel/schema";
${LIFT}import { drop } from "drop-it";
export const rejectLater = (...delays: number[]): void =>
  unsafe("the fixture schedules a rejection nobody awaits on purpose", () => {
    for (const ms of delays) ${TIMER}(() => drop(async () => defect(${JSON.stringify(THROWN)})), ms);
  });
`,
  "unsafe/rejectWith.ts": `${LIFT}import { drop } from "drop-it";
export const rejectWith = (kind: string, ms: number): void =>
  unsafe("the fixture rejects with a reason that cannot be read, on purpose", () => {
    const unreadable = (): unknown => {
      if (kind === "revoked") {
        const r = Proxy.revocable({}, {});
        r.revoke();
        return r.proxy;
      }
      const e = new Error("unreadable");
      Object.defineProperty(e, "stack", { get() { AbortSignal.abort(new Error("stack getter")).throwIfAborted(); return ""; } });
      return e;
    };
    ${TIMER}(() => drop(async () => AbortSignal.abort(unreadable()).throwIfAborted()), ms);
  });
`,
  "revoked.server.ts": `import { loader } from "@keel/router";
import { app } from "./app.contract.ts";
import { ok } from "@keel/schema";
import { Data } from "./Data.schema.ts";
import { rejectWith } from "./unsafe/rejectWith.ts";
export const revoked = loader(app, "app.revoked", { output: Data }, () => {
  rejectWith("revoked", 30);
  return Promise.resolve(ok({ title: "revoked" }));
});
`,
  "stack.server.ts": `import { loader } from "@keel/router";
import { app } from "./app.contract.ts";
import { ok } from "@keel/schema";
import { Data } from "./Data.schema.ts";
import { rejectWith } from "./unsafe/rejectWith.ts";
export const stack = loader(app, "app.stack", { output: Data }, () => {
  rejectWith("stack", 30);
  return Promise.resolve(ok({ title: "stack" }));
});
`,
  "unsafe/rejectOnLoad.ts": `import { defect } from "@keel/schema";
${LIFT}import { drop } from "drop-it";
unsafe("the fixture rejects a promise at module scope on purpose", () => {
  if (process.env.LEAVE_MODE === "reject") drop(async () => defect(${JSON.stringify(THROWN)}));
});
export const rejectOnLoad = true;
`,
  "unsafe/throwOnLoad.ts": `${LIFT}unsafe("the fixture throws as its module is evaluated on purpose", () => {
  if (process.env.LEAVE_MODE === "throw") AbortSignal.abort(new Error(${JSON.stringify(PLANTED_ERROR)})).throwIfAborted();
});
export const throwOnLoad = true;
`,
  "Pii.schema.ts": `import { s } from "@keel/schema";
export const Pii = s.object({ email: s.string().pii("contact") });
`,
  "unsafe/throwWith.ts": `${LIFT}export const throwWith = (text: string): void =>
  unsafe("the fixture schedules an uncaught throw on purpose", () => {
    ${TIMER}(() => {
      AbortSignal.abort(new Error(text)).throwIfAborted();
    }, 30);
  });
`,
  "pii.server.ts": `import { action } from "@keel/router";
import { app } from "./app.contract.ts";
import { ok } from "@keel/schema";
import { Pii } from "./Pii.schema.ts";
import { throwWith } from "./unsafe/throwWith.ts";
export const pii = action(app, "app.pii", { input: Pii }, ({ email }) => {
  throwWith(\`user \${email} failed\`);
  return Promise.resolve(ok(null));
});
`,
  "late.server.ts": `import { loader } from "@keel/router";
import { app } from "./app.contract.ts";
import { ok } from "@keel/schema";
import { Data } from "./Data.schema.ts";
import { throwLater } from "./unsafe/throwLater.ts";
export const late = loader(app, "app.late", { output: Data }, () => {
  throwLater(30);
  return Promise.resolve(ok({ title: "late" }));
});
`,
  "float.server.ts": `import { loader } from "@keel/router";
import { app } from "./app.contract.ts";
import { ok } from "@keel/schema";
import { Data } from "./Data.schema.ts";
import { rejectLater } from "./unsafe/rejectLater.ts";
export const float = loader(app, "app.float", { output: Data }, () => {
  rejectLater(30);
  return Promise.resolve(ok({ title: "float" }));
});
`,
  "mixed.server.ts": `import { loader } from "@keel/router";
import { app } from "./app.contract.ts";
import { ok } from "@keel/schema";
import { Data } from "./Data.schema.ts";
import { rejectLater } from "./unsafe/rejectLater.ts";
import { throwLater } from "./unsafe/throwLater.ts";
export const mixed = loader(app, "app.mixed", { output: Data }, () => {
  throwLater(30);
  rejectLater(60);
  return Promise.resolve(ok({ title: "mixed" }));
});
`,
  "twice.server.ts": `import { loader } from "@keel/router";
import { app } from "./app.contract.ts";
import { ok } from "@keel/schema";
import { Data } from "./Data.schema.ts";
import { throwLater } from "./unsafe/throwLater.ts";
export const twice = loader(app, "app.twice", { output: Data }, () => {
  throwLater(30, 40);
  return Promise.resolve(ok({ title: "twice" }));
});
`,
  "slow.server.ts": `import { loader } from "@keel/router";
import { app } from "./app.contract.ts";
import { ok, type Result } from "@keel/schema";
import { Data } from "./Data.schema.ts";
import { announce } from "./unsafe/announce.ts";
import { later } from "./unsafe/later.ts";
export const slow = loader(
  app, "app.slow", { output: Data },
  () =>
    new Promise<Result<{ title: string }, never>>((resolve) => {
      announce("slow-started\\n");
      later(500, () => resolve(ok({ title: "slow" })));
    }),
);
`,
  "hang.server.ts": `import { loader } from "@keel/router";
import { app } from "./app.contract.ts";
import { Data } from "./Data.schema.ts";
import { announce } from "./unsafe/announce.ts";
export const hang = loader(
  app, "app.hang", { output: Data },
  () =>
    new Promise<never>(() => {
      announce("hang-started\\n");
    }),
);
`,
  "quiet.server.ts": `import { loader } from "@keel/router";
import { app } from "./app.contract.ts";
import { ok } from "@keel/schema";
import { Data } from "./Data.schema.ts";
import "./unsafe/rejectOnLoad.ts";
import "./unsafe/throwOnLoad.ts";
export const quiet = loader(app, "app.home", { output: Data }, () => Promise.resolve(ok({ title: "quiet" })));
`,
  "laundered.server.ts": `import { loader } from "@keel/router";
import { app } from "./app.contract.ts";
import { defect, ok } from "@keel/schema";
import { Data } from "./Data.schema.ts";
const save = async (): Promise<void> => defect(${JSON.stringify(THROWN)});
export const laundered = loader(app, "app.laundered", { output: Data }, () => {
  const jobs = [1].map((n) => ({ n, done: save() }));
  return Promise.resolve(ok({ title: jobs.length === 1 ? "laundered" : "none" }));
});
`,
  "app.contract.ts": `import { contract } from "@keel/router/contract";
export const app = contract("app", {
  "app.pii": { path: "/pii" },
  "app.home": { path: "/" },
  "app.late": { path: "/late" },
  "app.twice": { path: "/twice" },
  "app.float": { path: "/float" },
  "app.mixed": { path: "/mixed" },
  "app.slow": { path: "/slow" },
  "app.hang": { path: "/hang" },
  "app.revoked": { path: "/revoked" },
  "app.stack": { path: "/stack" },
  "app.laundered": { path: "/laundered" },
});
`,
  "routes.ts": `import { manifest } from "@keel/router";
import { app } from "./app.contract.ts";
import Home from "./Home.tsx";
import { float } from "./float.server.ts";
import { hang } from "./hang.server.ts";
import { late } from "./late.server.ts";
import { mixed } from "./mixed.server.ts";
import { pii } from "./pii.server.ts";
import { quiet } from "./quiet.server.ts";
import { revoked } from "./revoked.server.ts";
import { slow } from "./slow.server.ts";
import { laundered } from "./laundered.server.ts";
import { stack } from "./stack.server.ts";
import { twice } from "./twice.server.ts";
export const routes = manifest(app, {
  "app.home": { component: Home, loader: quiet },
  "app.late": { component: Home, loader: late },
  "app.pii": { component: Home, POST: pii },
  "app.twice": { component: Home, loader: twice },
  "app.float": { component: Home, loader: float },
  "app.mixed": { component: Home, loader: mixed },
  "app.slow": { component: Home, loader: slow },
  "app.hang": { component: Home, loader: hang },
  "app.revoked": { component: Home, loader: revoked },
  "app.stack": { component: Home, loader: stack },
  "app.laundered": { component: Home, loader: laundered },
});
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
export function buildLeaveFixture(): string {
  const fixture = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "keel-leave-")));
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
  // A plain npm package, which `keel check` does not judge: it calls what it is given and drops the result, as a package that leaves a promise unawaited does.
  write(
    fixture,
    "node_modules/drop-it/package.json",
    `${JSON.stringify({ name: "drop-it", version: "1.0.0", type: "module", main: "index.js", types: "index.d.ts" })}\n`,
  );
  write(fixture, "node_modules/drop-it/index.js", "export function drop(work) {\n  work();\n}\n");
  write(fixture, "node_modules/drop-it/index.d.ts", "export declare function drop(work: () => unknown): void;\n");
  for (const [rel, source] of Object.entries(APP_FILES)) write(fixture, `modules/app/${rel}`, source);
  const r = spawnSync(process.execPath, [path.join(REPO, "packages", "cli", "src", "bin.ts"), "build"], {
    cwd: fixture,
    encoding: "utf8",
    env: { ...process.env, KEEL_AGENT: "1" },
  });
  if (r.status !== 0) throw new Error(`keel build failed (status ${String(r.status)}): ${childOutput(r)}`);
  return fixture;
}

export const freePort = (): Promise<number> =>
  new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.listen(0, () => {
      const addr = srv.address();
      srv.close(() => (typeof addr === "object" && addr !== null ? resolve(addr.port) : reject(new Error("no port"))));
    });
  });

/** A json record of the server's log, as far as these tests read it. */
export type LogRecord = {
  readonly kind: string;
  readonly code?: string;
  readonly message?: string;
  readonly frames?: unknown;
};

function recordOf(line: string): LogRecord | undefined {
  if (!line.startsWith("{")) return undefined;
  try {
    const v: unknown = JSON.parse(line);
    if (typeof v !== "object" || v === null) return undefined;
    const kind: unknown = Reflect.get(v, "kind");
    if (typeof kind !== "string") return undefined;
    const code: unknown = Reflect.get(v, "code");
    const message: unknown = Reflect.get(v, "message");
    return {
      kind,
      ...(typeof code === "string" ? { code } : {}),
      ...(typeof message === "string" ? { message } : {}),
      frames: Reflect.get(v, "frames"),
    };
  } catch {
    return undefined;
  }
}

export type Server = {
  readonly port: number;
  readonly child: ChildProcess;
  /** Every line written to stdout and stderr so far. */
  readonly text: () => string;
  /** The json records written so far. */
  readonly records: () => LogRecord[];
  readonly e1577: () => LogRecord[];
  /** Resolves true once `pred` holds (checked on every chunk of output), false if the process exits first. */
  readonly until: (pred: () => boolean) => Promise<boolean>;
  readonly exited: Promise<number | null>;
  readonly stop: () => void;
};

/** Starts `dist/web/server.mjs` of `fixture` in json format on a free port. */
export async function startServer(fixture: string, extra: Record<string, string> = {}): Promise<Server> {
  const port = await freePort();
  const child = spawn(process.execPath, [path.join(fixture, "dist", "web", "server.mjs")], {
    cwd: fixture,
    env: deployEnv({ PORT: String(port), KEEL_SECRET: "s".repeat(32), KEEL_FORMAT: "json", ...extra }),
    stdio: ["ignore", "pipe", "pipe"],
  });
  let buf = "";
  const waiters: (() => void)[] = [];
  const onData = (d: Buffer): void => {
    buf += d.toString();
    for (const w of [...waiters]) w();
  };
  child.stdout?.on("data", onData);
  child.stderr?.on("data", onData);
  const exited = new Promise<number | null>((resolve) => child.on("close", (code) => resolve(code)));
  const records = (): LogRecord[] =>
    buf
      .split("\n")
      .map(recordOf)
      .filter((r): r is LogRecord => r !== undefined);
  return {
    port,
    child,
    text: () => buf,
    records,
    e1577: () => records().filter((r) => r.kind === "diag" && r.code === "E1577"),
    until: (pred) =>
      new Promise<boolean>((resolve) => {
        if (pred()) return resolve(true);
        const check = (): void => {
          if (pred()) resolve(true);
        };
        waiters.push(check);
        void exited.then(() => resolve(pred()));
      }),
    exited,
    stop: () => {
      if (child.exitCode === null && child.signalCode === null) child.kill("SIGKILL");
    },
  };
}

/** One GET of `pathname` on `port`: the status, or 0 when the connection fails. */
export const statusOf = (port: number, pathname: string): Promise<number> =>
  fetch(`http://127.0.0.1:${port}${pathname}`).then(
    (r) => r.status,
    () => 0,
  );

/** One request's status, headers (names in lower case) and body, or status 0 when the connection fails. */
export type Answer = {
  readonly status: number;
  readonly headers: Readonly<Record<string, string>>;
  readonly body: string;
};
export const answerOf = (port: number, pathname: string, method = "GET"): Promise<Answer> =>
  fetch(`http://127.0.0.1:${port}${pathname}`, { method }).then(
    async (r) => ({ status: r.status, headers: Object.fromEntries(r.headers.entries()), body: await r.text() }),
    () => ({ status: 0, headers: {}, body: "" }),
  );

/** Retries `statusOf` of `/` until the server answers, bounded by a count of attempts. */
export async function listening(server: Server): Promise<boolean> {
  for (let i = 0; i < 4000 && server.child.exitCode === null; i++) {
    if ((await statusOf(server.port, "/")) === 200) return true;
  }
  return false;
}

/** Whether a TCP connection to `port` is refused. */
export const refused = (port: number): Promise<boolean> =>
  new Promise((resolve) => {
    const sock = net.connect({ port, host: "127.0.0.1" });
    sock.once("connect", () => {
      sock.destroy();
      resolve(false);
    });
    sock.once("error", () => resolve(true));
  });
