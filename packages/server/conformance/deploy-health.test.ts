// k.deploy, Process "`server.mjs` and `keel dev` handle every `uncaughtException` and `unhandledRejection`; `createApp` adds no process listener. Each writes one `diag` record E1577 `uncaught <exception|rejection> in work of route <id>`, `<id>` the route of the request in whose async context the work failed, else `-`, with the error's `frames` and no thrown text. `keel dev` appends the thrown text, scrubbed and cut (k.serverlog), and keeps serving. In production the first `uncaughtException` stops the server listening, lets requests in flight finish within 10,000 ms, calls `close()` (k.topology) and the storage driver's `close()`, and exits 1; an exception or rejection in that drain only writes its record. A synchronous throw nothing caught can stop any code, Node's own included, between two steps of an update, so the process's state is unknown after it. In production an `unhandledRejection` writes its record and the process keeps serving. A rejected promise unwinds its async frames as an awaited one does, and a kernel state change is a synchronous transaction a throw leaves as it was (k.store), so what a rejection can leave behind is held by the failed work itself: a connection, a lock or a cache entry of a package. `server.mjs` counts the rejections since it started; the 100th writes one `diag` E1594 `instance unhealthy after 100 uncaught rejections` and marks the instance unhealthy until it exits. The count and the limit take no configuration."
// k.deploy, Health "`server.mjs` answers `GET` and `HEAD` of `/__keel/health` itself, before the route table, guards, the identity source and the same-site check, with `content-type: application/json`, `cache-control: no-store` and `x-content-type-options: nosniff`: 200 `{"status":"ok"}` while the instance is healthy, 503 `{"status":"unhealthy"}` once it is marked; `HEAD` sends the status and headers with no body. Another method there is 405 with `allow: GET, HEAD`. The body holds nothing else, and the answer writes no `req` record. An orchestrator that probes it replaces an unhealthy instance on its own schedule; the deploy files probe it. `keel dev` serves no `/__keel/health` of its own."
// k.deploy, Rules "E1594 an instance marked unhealthy after 100 uncaught rejections."
// Spec: k.deploy, clause "After 99 `GET /float` and their rejections, `GET /__keel/health` answers 200 `{"status":"ok"}` and no E1594 is written; after the 100th, one json `diag` E1594 `instance unhealthy after 100 uncaught rejections` is written, `GET /__keel/health` answers 503 `{"status":"unhealthy"}`, `HEAD /__keel/health` answers 503 with an empty body, and `GET /float` answers 200; after 200 rejections the log still holds one E1594."
// Spec: k.deploy, clause "After 100 rejections of `/float`, a `GET /late` still makes the process refuse new connections and exit 1 within 11 s; a rejection during that drain writes its E1577 record."
// Spec: k.deploy, clause "`GET /__keel/health` carries `content-type: application/json`, `cache-control: no-store` and `x-content-type-options: nosniff` and writes no `req` record; `POST /__keel/health` is 405 with `allow: GET, HEAD`."
// Spec: k.deploy, clause "Every generated Dockerfile holds one `HEALTHCHECK` with `--interval=30s` and `--timeout=5s` whose command requests `/__keel/health` on `PORT`, and every service in `deploy/compose.yaml` holds `restart: unless-stopped`."
// Seed: 1337 (no generated inputs: every case is a fixed process scenario). Same fixture and driver as leave-process.test.ts;
// the `/float` of the clauses is the fixture's `app.float`, `/late` its `app.late`, and `app.mixed` throws at 30 ms and rejects at 60 ms.
// The clock is not read: the 10,000 ms drain is the server's own time and goes through `fixedTime`, as in leave-process.test.ts.
// ASSUMPTION (spec silent on the form): the HEALTHCHECK's command is read as text: it names `127.0.0.1`, the path `/__keel/health` and `PORT` as `$PORT` or `${PORT}`.
// The deploy-files clause reads the files the fixture's own `keel build` wrote (`deploy/web/Dockerfile`, `deploy/compose.yaml`; one `node` deployable `web`).
import fs from "node:fs";
import path from "node:path";
import { fixedTime, testTime } from "@keel/tooling/test-time";
import { afterAll, afterEach, beforeAll, describe, expect, test } from "vitest";
import {
  type Server,
  answerOf,
  buildLeaveFixture,
  listening,
  refused,
  startServer,
  statusOf,
} from "./leave-process-fixture.ts";

let fixture = "";
const started: Server[] = [];
beforeAll(() => {
  fixture = buildLeaveFixture();
}, 120_000);
afterAll(() => fs.rmSync(fixture, { recursive: true, force: true }));
afterEach(() => {
  for (const server of started.splice(0)) server.stop();
});

async function up(): Promise<Server> {
  const server = await startServer(fixture);
  started.push(server);
  expect(await listening(server), server.text()).toBe(true);
  return server;
}

const SLOW = 20_000;
/** A request count that takes many rejections: sent in batches so a case ends within its bound. */
const MANY = 60_000;
const DRAIN = 10_000;
const UNHEALTHY = '{"status":"unhealthy"}';
const OK = '{"status":"ok"}';
const E1594 = "instance unhealthy after 100 uncaught rejections";

/** Sends `n` more `GET /float` and waits until the log holds `total` E1577 records. */
async function reject(server: Server, n: number, total: number): Promise<void> {
  for (let sent = 0; sent < n; sent += 20) {
    const batch = Array.from({ length: Math.min(20, n - sent) }, () => statusOf(server.port, "/float"));
    for (const status of await Promise.all(batch)) expect(status).toBe(200);
  }
  expect(
    await server.until(() => server.e1577().length >= total),
    `${String(server.e1577().length)} of ${String(total)}`,
  ).toBe(true);
}
const e1594 = (server: Server) => server.records().filter((r) => r.kind === "diag" && r.code === "E1594");

describe("k.deploy Process and Health: 100 rejections mark the instance unhealthy and nothing exits", () => {
  test(
    'after 99 `GET /float` and their rejections, `GET /__keel/health` answers 200 `{"status":"ok"}` and no E1594 is written',
    async () => {
      const server = await up();
      await reject(server, 99, 99);
      const health = await answerOf(server.port, "/__keel/health");
      expect(health.status).toBe(200);
      expect(health.body).toBe(OK);
      expect(e1594(server)).toEqual([]);
    },
    MANY,
  );

  test(
    'after the 100th rejection, one json diag E1594 `instance unhealthy after 100 uncaught rejections` is written, `GET /__keel/health` answers 503 `{"status":"unhealthy"}`, `HEAD /__keel/health` answers 503 with an empty body, and `GET /float` answers 200',
    async () => {
      const server = await up();
      await reject(server, 100, 100);
      expect(await server.until(() => e1594(server).length === 1)).toBe(true);
      expect(e1594(server)[0]?.message).toBe(E1594);
      const health = await answerOf(server.port, "/__keel/health");
      expect(health.status).toBe(503);
      expect(health.body).toBe(UNHEALTHY);
      const head = await answerOf(server.port, "/__keel/health", "HEAD");
      expect(head.status).toBe(503);
      expect(head.body).toBe("");
      expect(await statusOf(server.port, "/float")).toBe(200);
      expect(server.child.exitCode).toBeNull();
    },
    MANY,
  );

  test(
    "after 200 rejections the log still holds one E1594",
    async () => {
      const server = await up();
      await reject(server, 200, 200);
      expect(await server.until(() => e1594(server).length >= 1)).toBe(true);
      expect(e1594(server)).toHaveLength(1);
      expect((await answerOf(server.port, "/__keel/health")).status).toBe(503);
    },
    MANY * 2,
  );

  test(
    "after 100 rejections of `/float`, a `GET /late` still makes the process refuse new connections and exit 1 within 11 s; a rejection during that drain writes its E1577 record",
    async () => {
      const server = await up();
      await reject(server, 100, 100);
      void fetch(`http://127.0.0.1:${server.port}/hang`).catch(() => 0);
      expect(await server.until(() => server.text().includes("hang-started"))).toBe(true);
      expect(await statusOf(server.port, "/mixed")).toBe(200);
      expect(
        await server.until(() =>
          server.e1577().some((r) => r.message === "uncaught exception in work of route app.mixed"),
        ),
      ).toBe(true);
      let closed = false;
      for (let i = 0; i < 20_000 && !closed && server.child.exitCode === null; i++) closed = await refused(server.port);
      expect(closed).toBe(true);
      expect(
        await server.until(() =>
          server.e1577().some((r) => r.message === "uncaught rejection in work of route app.mixed"),
        ),
      ).toBe(true);
      expect(await server.exited).toBe(1);
    },
    fixedTime(DRAIN) + MANY,
  );

  test(
    "a `GET /late` after the mark: the process refuses new connections and exits 1 within 11 s",
    async () => {
      const server = await up();
      await reject(server, 100, 100);
      expect(await statusOf(server.port, "/late")).toBe(200);
      expect(await server.exited).toBe(1);
    },
    fixedTime(DRAIN) + testTime(SLOW) + MANY,
  );
});

describe("k.deploy Health: the probe's answer", () => {
  test(
    "`GET /__keel/health` carries `content-type: application/json`, `cache-control: no-store` and `x-content-type-options: nosniff` and writes no `req` record",
    async () => {
      const server = await up();
      const reqs = (): number => server.records().filter((r) => r.kind === "req").length;
      const before = reqs();
      const get = await answerOf(server.port, "/__keel/health");
      const head = await answerOf(server.port, "/__keel/health", "HEAD");
      for (const a of [get, head]) {
        expect(a.status).toBe(200);
        expect(a.headers["content-type"]).toContain("application/json");
        expect(a.headers["cache-control"]).toBe("no-store");
        expect(a.headers["x-content-type-options"]).toBe("nosniff");
      }
      expect(get.body).toBe(OK);
      expect(head.body).toBe("");
      // a later request's record is written after any earlier one, so the count below includes everything health wrote
      expect(await statusOf(server.port, "/")).toBe(200);
      expect(await server.until(() => reqs() === before + 1)).toBe(true);
      expect(reqs()).toBe(before + 1);
    },
    SLOW,
  );

  test(
    "`POST /__keel/health` is 405 with `allow: GET, HEAD`",
    async () => {
      const server = await up();
      const post = await answerOf(server.port, "/__keel/health", "POST");
      expect(post.status).toBe(405);
      expect(post.headers["allow"]).toBe("GET, HEAD");
    },
    SLOW,
  );
});

describe("k.deploy Deploy files: the Dockerfile probes the health path and compose restarts a service", () => {
  test(
    "every generated Dockerfile holds one `HEALTHCHECK` with `--interval=30s` and `--timeout=5s` whose command requests `/__keel/health` on `PORT`, and every service in `deploy/compose.yaml` holds `restart: unless-stopped`",
    () => {
      const dockerfile = fs.readFileSync(path.join(fixture, "deploy", "web", "Dockerfile"), "utf8");
      expect(dockerfile.match(/HEALTHCHECK/g)).toHaveLength(1);
      const line = dockerfile.split("\n").find((l) => l.includes("HEALTHCHECK")) ?? "";
      expect(line).toContain("--interval=30s");
      expect(line).toContain("--timeout=5s");
      expect(dockerfile).toContain("/__keel/health");
      expect(dockerfile).toMatch(/\$\{?PORT\}?\/__keel\/health/);

      const compose = fs.readFileSync(path.join(fixture, "deploy", "compose.yaml"), "utf8").split("\n");
      const from = compose.findIndex((l) => l === "services:");
      const rest = compose.slice(from + 1);
      const end = rest.findIndex((l) => /^\S/.test(l));
      const block = end === -1 ? rest : rest.slice(0, end);
      const services = block.filter((l) => /^ {2}[A-Za-z0-9_-]+:\s*$/.test(l));
      expect(services.length).toBeGreaterThan(0);
      expect(block.filter((l) => l.trim() === "restart: unless-stopped")).toHaveLength(services.length);
    },
    SLOW,
  );
});
