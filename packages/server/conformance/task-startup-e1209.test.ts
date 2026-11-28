// Spec: k.task, clause "A server whose startup evaluates a module calling `task` at its top level writes one E1209 `diag` record to its log and exits 1."
// Seed 1337 (no generated inputs: one build, two starts). The fixture is built once with `keel build` (the module's task starts only when FX_TASK=start, so the build evaluates none) and its `server.mjs` is started in a child process on a port the OS just freed.
// ASSUMPTION (spec silent): "one E1209 record" is one json record of kind `diag` and code `E1209` in the child's output (the server logs json under KEEL_FORMAT=json, as the neighbouring cases start it); the exit is awaited, with no timer, within the test's own time bound.
import fs from "node:fs";
import { testTime } from "@keel/tooling/test-time";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { startServer } from "./leave-process-fixture.ts";
import { MARKER, buildStartupFixture } from "./task-startup-fixture.ts";

const SLOW = testTime(240_000);
let fixture = "";
beforeAll(() => {
  fixture = buildStartupFixture();
}, SLOW);
afterAll(() => fs.rmSync(fixture, { recursive: true, force: true }));

describe("k.task Where it runs: a server whose startup evaluates a task", () => {
  test(
    "A server whose startup evaluates a module calling `task` at its top level writes one E1209 `diag` record to its log and exits 1",
    async () => {
      const server = await startServer(fixture, { FX_TASK: "start" });
      try {
        const code = await server.exited;
        expect(code).toBe(1);
        const records = server.records().filter((r) => r.kind === "diag" && r.code === "E1209");
        expect(records).toHaveLength(1);
        expect(records[0]?.message, "the record holds the message a server adds").toContain(
          "task where no page runs: await it, enqueue a job, use a runner, or start it in a page",
        );
        expect(server.text()).not.toContain(MARKER);
        expect(
          server
            .text()
            .split("\n")
            .filter((l) => /^\s+at /.test(l)),
        ).toEqual([]);
      } finally {
        server.stop();
      }
    },
    SLOW,
  );
});
