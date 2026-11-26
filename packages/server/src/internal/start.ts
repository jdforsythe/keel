import { existsSync } from "node:fs";
import { join } from "node:path";
import { serve } from "@hono/node-server";
import { peerKey } from "@keel/compiler/hosting/peerKey";
import { createCtx } from "@keel/ctx";
import { serverProcess } from "@keel/reactive/internal";
import { createApp } from "@keel/server";
import { onUncaught } from "@keel/server/internal/onUncaught";
import type { StartOptions } from "../types/StartOptions.ts";
import { DeployEnv } from "./DeployEnv.ts";
import { UNHEALTHY_AFTER } from "./UNHEALTHY_AFTER.ts";
import { diagLine } from "./diagLine.ts";
import { health } from "./health.ts";

const line = (text: string): void => {
  process.stdout.write(`${text}\n`);
};

/**
 * Serve one `node` deployable in production (`@keel/server/internal/start`, k.topology Build; only the generated entry calls
 * it). A `'sqlite'` deployable on a Node older than 22.13 (`node`, the running version by default) prints one E1560 naming
 * both versions and exits 1 before the driver loads. Parses `process.env` with `DeployEnv`: a failure prints one E1560 naming the key, never its value, and exits 1.
 * Then serves `createApp` (production, real `ctx`, its route table, runners, the identity source, peers by `KEEL_PEER_<NAME>`, `origin`
 * from `KEEL_ORIGIN`, `allow` from `KEEL_ALLOW_ORIGINS`) on `PORT`, its storage the driver `open` opened on
 * `KEEL_DATABASE_URL` when given (k.deploy Storage; a std.db E2152 or E2153 prints that diag and exits 1), and on
 * SIGTERM or SIGINT stops listening, awaits `close()`, then the driver's `close()`, and exits 0, or 1 when either rejects (nothing is printed);
 * a second signal during shutdown does nothing. Every `uncaughtException` and `unhandledRejection` prints one E1577
 * `diag` with none of the thrown text (`onUncaught`, k.deploy Process). The first exception then stops listening, lets
 * requests in flight finish for at most 10,000 ms, awaits `close()` and the driver's `close()`, and exits 1; a later
 * one prints its record only. A rejection is counted and the process serves on; the 100th since start prints one E1594
 * and marks the instance unhealthy until it exits. `/__keel/health` (`health`) is answered before `app.fetch`.
 */
export async function start(o: StartOptions, node = process.versions.node): Promise<void> {
  const peers = Object.keys(o.topology).filter((n) => n !== o.deployable && o.topology[n]?.adapter === "node");
  const storage = o.topology[o.deployable]?.storage ?? "file";
  const keys = ["PORT", "KEEL_ORIGIN", "KEEL_SECRET", "KEEL_ALLOW_ORIGINS", "KEEL_DATABASE_URL", ...peers.map(peerKey)];
  const given: Record<string, string> = {};
  for (const k of keys) {
    const v = process.env[k];
    if (v !== undefined) given[k] = v;
  }
  const json = process.env.KEEL_FORMAT === "json";
  const format = json ? "json" : "compact";
  // Set as startup reaches them, so a fault at any point drains what exists.
  const live: {
    server?: ReturnType<typeof serve>;
    app?: Awaited<ReturnType<typeof createApp>>;
    opened?: Awaited<ReturnType<NonNullable<StartOptions["open"]>>>;
  } = {};
  let stopping = false;
  let busy = 0;
  let idle = (): void => undefined;
  const closed = (f: () => Promise<unknown> | undefined): Promise<boolean> =>
    Promise.resolve()
      .then(f)
      .then(
        () => true,
        () => false,
      );
  const stop = (fault: boolean): void => {
    if (stopping) return;
    stopping = true;
    live.server?.close();
    const drained = async (): Promise<number> => {
      if (fault)
        await new Promise<void>((done) => {
          idle = done;
          if (busy === 0) done();
          setTimeout(done, 10_000);
        });
      const a = await closed(() => live.app?.close());
      const st = await closed(() => live.opened?.close?.());
      return fault || !a || !st ? 1 : 0;
    };
    // The exit owns the drain: its code, or 1 if the drain itself fails.
    drained().then(
      (code) => process.exit(code),
      () => process.exit(1),
    );
  };
  // This process serves for good: a task anywhere in it but a document render is E1209 (k.reactive Tasks).
  serverProcess.on = true;
  let rejections = 0;
  let unhealthy = false;
  onUncaught({ format, write: line }, o.dir, false, (kind) => {
    if (kind === "exception") stop(true);
    else if (++rejections === UNHEALTHY_AFTER) {
      unhealthy = true;
      line(
        diagLine(format, { code: "E1594", message: `instance unhealthy after ${UNHEALTHY_AFTER} uncaught rejections` }),
      );
    }
  });
  const fail = (message: string, code = "E1560"): never => {
    line(diagLine(format, { code, message }));
    return process.exit(1);
  };
  const [major = 0, minor = 0] = node.split(".").map(Number);
  if (storage === "sqlite" && major * 1e3 + minor < 22013)
    return fail(`storage 'sqlite' needs Node 22.13 or newer; this is ${node}`);
  const env = DeployEnv(peers, storage).decodeStrings(given);
  if (!env.ok) {
    const key = String(env.error.data.issues[0]?.path[0] ?? "environment");
    return fail(`${key} fails DeployEnv (${env.error.data.issues[0]?.rule ?? "invalid"}); set it where the image runs`);
  }
  // The URL is a secret (k.deploy Storage): parsed only after DeployEnv accepted it, and never printed.
  const url = env.value.KEEL_DATABASE_URL;
  const opened = await (o.open === undefined
    ? undefined
    : o.open(new URL(typeof url === "string" ? url : "file:/data/keel.sqlite")).catch((e: unknown) => {
        const code: unknown = Reflect.get(Object(e), "code");
        if (code !== "E2152" && code !== "E2153") throw e;
        return fail(e instanceof Error ? e.message.replace(/^E215[23] /, "") : String(code), code);
      }));
  if (opened !== undefined) live.opened = opened;
  const std = join(o.dir, "std.json");
  const app = await createApp({
    topology: o.topology,
    origins: o.origins ?? {},
    deployable: o.deployable,
    routes: o.routes,
    ctx: createCtx({ mode: "real", ...(opened === undefined ? {} : { drivers: { storage: opened } }) }),
    runners: o.runners,
    identity: o.identity,
    peers: Object.fromEntries(peers.map((p) => [p, String(env.value[peerKey(p)])])),
    secret: env.value.KEEL_SECRET,
    assets: o.dir,
    artifacts: o.dir,
    log: { format, write: line },
    ...(existsSync(std) ? { std } : {}),
    ...(env.value.KEEL_ORIGIN === undefined ? {} : { origin: env.value.KEEL_ORIGIN }),
    ...(env.value.KEEL_ALLOW_ORIGINS === undefined
      ? {}
      : {
          allow: env.value.KEEL_ALLOW_ORIGINS.split(",").map((o) => o.trim()),
        }),
  });
  live.app = app;
  const port = env.value.PORT ?? 8080;
  const srv = serve({ fetch: (request) => health(request, unhealthy) ?? app.fetch(request), port }, (a) => {
    line(json ? JSON.stringify({ kind: "summary", name: "listen", port: a.port }) : `ok listening on port ${a.port}`);
  });
  live.server = srv;
  srv.on("request", (_q, res) => {
    busy++;
    res.on("close", () => {
      if (--busy === 0) idle();
    });
  });
  // Only an error before the server listens is the bind failure.
  srv.on("error", (e) => {
    if (srv.listening) return;
    fail(`PORT ${port} fails to bind (${"code" in e ? e.code : "error"}); free it or set another PORT`);
  });
  process.on("SIGTERM", () => stop(false));
  process.on("SIGINT", () => stop(false));
}
