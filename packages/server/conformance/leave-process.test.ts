// k.process, Process "The production entry (`server.mjs`) and `keel dev` handle every `uncaughtException` and `unhandledRejection`; `createApp` adds no process listener. Each writes one `diag` record E1577 `uncaught <exception|rejection> in work of route <id>: ` then the thrown value's form from `<class>` on (k.serverlog Thrown values), `<id>` the route of the request in whose async context the work failed, else `-`, with the error's `frames`. With full text on (k.serverlog: dev, or before `KEEL_LOG_THROWN`'s instant) the text follows in that record, scrubbed and cut; `keel dev` keeps serving. In production the first `uncaughtException` stops the server listening, lets requests in flight finish within 10,000 ms, calls `close()` (k.topology) and the storage driver's `close()`, and exits 1; an exception or rejection in that drain only writes its record. In production an `unhandledRejection` writes its record and the process keeps serving. `server.mjs` counts the rejections since it started; the 100th writes one `diag` E1594 `instance unhealthy after 100 uncaught rejections` and marks the instance unhealthy until it exits. The count and the limit take no configuration. Neither listener throws: a reason it cannot read (a `stack` getter that throws, a `Proxy`, a revoked one) gives a record with `frames` `[]`, and a rejection's is counted."
// k.process, Rules "E1577 an uncaught exception or unhandled rejection in a served process, of a value Keel did not raise"
// Spec: k.process, clause "`server.mjs` of a fixture whose loader of route `app.late`, at `/late`, answers 200 and throws from a timer 30 ms later: one E1577 json `diag` whose message starts `uncaught exception in work of route app.late: ` and holds no thrown text; a new connection is then refused, a request in flight completes, and the process exits 1 within 11 s."
// Spec: k.process, clause "`server.mjs` of a fixture whose loader of route `app.float`, at `/float`, answers 200 and leaves a promise that rejects 30 ms later unawaited: one E1577 json `diag` whose message starts `uncaught rejection in work of route app.float: ` and holds no thrown text; a later `GET /float` answers 200 and `GET /__keel/health` answers 200 `{\"status\":\"ok\"}`. A promise rejected at module scope and never awaited writes one E1577 naming route `-`, and the process keeps serving."
// Seed: 1337 (no generated inputs: every case is a fixed process scenario). Spawns the built `server.mjs` of a `keel build`
// fixture in json format on a port the OS just freed (never a fixed one); each child is killed in `afterEach`.
// Waits are on the child's output and exit events and on bounded retries. The clock is not read: the 11 s of the clause
// is the test's own timeout, and the drain bound (10,000 ms) is exercised with a request that never ends.
// The fixture's loaders are `app.late` (an exception from a timer), `app.float` (a rejection nothing awaits, made by a package-like helper that drops the promise it is given, as a plain npm package does) and `app.mixed`; the clauses' `/late` and `/float` are those routes, and the record names the route id, `app.late` and `app.float`.
// The 100-rejection, health and drain-after-mark clauses are in deploy-health.test.ts; the dev half of the Process clauses is in packages/cli/conformance/dev-uncaught.test.ts; the listener clause is in leave-process-listeners.test.ts.
import fs from "node:fs";
import { fixedTime, testTime } from "@keel/tooling/test-time";
import { afterAll, afterEach, beforeAll, describe, expect, test } from "vitest";
import {
  type Server,
  THROWN,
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
}, fixedTime(120_000));
afterAll(() => fs.rmSync(fixture, { recursive: true, force: true }));
afterEach(() => {
  for (const server of started.splice(0)) server.stop();
});

async function up(extra: Record<string, string> = {}): Promise<Server> {
  const server = await startServer(fixture, extra);
  started.push(server);
  expect(await listening(server), server.text()).toBe(true);
  return server;
}

const GET = (server: Server, pathname: string): Promise<number> => statusOf(server.port, pathname);
/** Each case ends within this bound: the exit the clauses name is at most 11 s after the record, startup is a second or two. */
const SLOW = 20_000;
/**
 * The drain the clause names: the server waits 10,000 ms for a request that never ends. That wait is the server's own
 * time, so it does not scale; the startup and requests around it take the case's scaled bound.
 */
const DRAIN = 10_000;

describe("k.process Process: server.mjs handles an uncaught exception with one E1577 record, drains and exits 1", () => {
  test(
    "`/late` answers 200 and throws from a timer 30 ms later: one E1577 json diag whose message starts `uncaught exception in work of route app.late: ` and holds no thrown text; a new connection is then refused, a request in flight completes, and the process exits 1 within 11 s",
    async () => {
      const server = await up();
      const inFlight = fetch(`http://127.0.0.1:${server.port}/slow`).then((r) => r.status);
      expect(await server.until(() => server.text().includes("slow-started"))).toBe(true);
      expect(await GET(server, "/late")).toBe(200);
      expect(await server.until(() => server.e1577().length > 0)).toBe(true);

      let closed = false;
      for (let i = 0; i < 20_000 && !closed && server.child.exitCode === null; i++) closed = await refused(server.port);
      expect(closed).toBe(true);
      expect(await inFlight).toBe(200);
      const code = await server.exited;
      expect(code).toBe(1);

      const records = server.e1577();
      expect(records).toHaveLength(1);
      expect(records[0]?.message?.startsWith("uncaught exception in work of route app.late: ")).toBe(true);
      expect(records[0]?.message).not.toContain(THROWN);
      expect(server.text()).not.toContain(THROWN);
      expect(Array.isArray(records[0]?.frames)).toBe(true);
    },
    SLOW,
  );

  test(
    "the drain is bounded: a request that never ends does not keep the process from exiting 1 within the test bound",
    async () => {
      const server = await up();
      void fetch(`http://127.0.0.1:${server.port}/hang`).catch(() => 0);
      void fetch(`http://127.0.0.1:${server.port}/late`).catch(() => 0);
      expect(await server.until(() => server.e1577().length > 0)).toBe(true);
      expect(await server.exited).toBe(1);
    },
    fixedTime(DRAIN) + testTime(SLOW),
  );

  test(
    "two throws while a request is in flight: the drain is still running at the second, which writes its record and changes nothing else: two E1577 records, exit 1",
    async () => {
      const server = await up();
      void fetch(`http://127.0.0.1:${server.port}/hang`).catch(() => 0);
      expect(await server.until(() => server.text().includes("hang-started"))).toBe(true);
      expect(await GET(server, "/twice")).toBe(200);
      expect(await server.until(() => server.e1577().length >= 2)).toBe(true);
      expect(server.child.exitCode).toBeNull();
      expect(await server.exited).toBe(1);
      const records = server.e1577();
      expect(records).toHaveLength(2);
      for (const r of records)
        expect(r.message?.startsWith("uncaught exception in work of route app.twice: ")).toBe(true);
      expect(server.text()).not.toContain(THROWN);
    },
    fixedTime(DRAIN) + testTime(SLOW),
  );
});

describe("k.process Process: server.mjs handles an unhandled rejection with one E1577 record and keeps serving", () => {
  test(
    '`/float` answers 200 and leaves a promise that rejects 30 ms later unawaited: one E1577 json diag whose message starts `uncaught rejection in work of route app.float: ` and holds no thrown text; a later `GET /float` answers 200 and `GET /__keel/health` answers 200 `{"status":"ok"}`',
    async () => {
      const server = await up();
      expect(await GET(server, "/float")).toBe(200);
      expect(await server.until(() => server.e1577().length > 0)).toBe(true);
      expect(await GET(server, "/float")).toBe(200);
      const health = await answerOf(server.port, "/__keel/health");
      expect(health.status).toBe(200);
      expect(health.body).toBe('{"status":"ok"}');
      expect(server.child.exitCode).toBeNull();

      const first = server.e1577()[0];
      expect(first?.message?.startsWith("uncaught rejection in work of route app.float: ")).toBe(true);
      expect(first?.message).not.toContain(THROWN);
      expect(Array.isArray(first?.frames)).toBe(true);
      expect(server.text()).not.toContain(THROWN);
    },
    SLOW,
  );

  test(
    "`const jobs = [1].map((n) => ({ n, done: save() }))` in a loader, with `save` rejecting (which `keel build` passes: k.given Not held, a promise in a property of an object in a collection, whose rejection still reaches Run time), is reported at run time: one E1577 json diag whose message starts `uncaught rejection in work of route app.laundered: `, no thrown text, and the process keeps serving",
    async () => {
      const server = await up();
      expect(await GET(server, "/laundered")).toBe(200);
      expect(await server.until(() => server.e1577().length > 0)).toBe(true);
      expect(await GET(server, "/laundered")).toBe(200);
      expect(server.child.exitCode).toBeNull();
      const records = server.e1577();
      expect(records[0]?.message?.startsWith("uncaught rejection in work of route app.laundered: ")).toBe(true);
      expect(server.text()).not.toContain(THROWN);
    },
    SLOW,
  );

  test(
    "a promise rejected at module scope and never awaited writes one E1577 naming route `-`, and the process keeps serving",
    async () => {
      const server = await startServer(fixture, { LEAVE_MODE: "reject" });
      started.push(server);
      expect(await server.until(() => server.e1577().length > 0)).toBe(true);
      expect(await listening(server), server.text()).toBe(true);
      expect(await GET(server, "/")).toBe(200);
      expect(server.child.exitCode).toBeNull();
      const records = server.e1577();
      expect(records).toHaveLength(1);
      expect(records[0]?.message?.startsWith("uncaught rejection in work of route -: ")).toBe(true);
      expect(server.text()).not.toContain(THROWN);
    },
    SLOW,
  );

  test(
    "negative: a server that is never sent a throwing request keeps serving and writes no E1577",
    async () => {
      const server = await up();
      for (let i = 0; i < 5; i++) expect(await GET(server, "/")).toBe(200);
      expect(server.e1577()).toEqual([]);
      expect(server.child.exitCode).toBeNull();
    },
    SLOW,
  );
});
