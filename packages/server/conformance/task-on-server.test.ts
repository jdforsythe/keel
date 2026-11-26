// @vitest-environment happy-dom
// Spec: k.task, clause "On a server, `task(ctx, work)` inside `scope(fn)` in a loader throws E1209, the request answers 500 with one `keel.unexpected` `diag`, and `work` is never called; in a component the server renders into a document it throws nothing and `work` is never called."
// Spec: k.task, clause "The browser bundle of `@keel/reactive` holds no text `task where no page runs`; the server's 500 `diag` and the build's E1209 record hold the message."
// The browser bundle half of the `task where no page runs` clause is asserted in packages/cli/conformance/task-bundle-text.test.ts and the build's record half in task-e1209-run-time.test.ts; the 500 `diag` half is the last case here.
// Seed: 1337 (fc.assert below). The server is `createApp` in production, as render-throw-log.test.ts serves it.
// ASSUMPTION (spec silent on the entry): `createApp` marks the process a server, as `server.mjs` does through it; the loader catches the throw to read its code and rethrows it, so the diag and the 500 are the server's own.
// Time: no timers; `work` is a counter and a macrotask turn is awaited with a settled promise chain.
import { createCtx } from "@keel/ctx";
import { scope, task } from "@keel/reactive";
import { loader, manifest } from "@keel/router";
import { contract } from "@keel/router/contract";
import { ok, s } from "@keel/schema";
import { topology } from "@keel/server";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { SEED, createApp } from "./fixtures.ts";

const appContract = contract("app", { "app.t": { path: "/t" } });
const Out = s.object({ v: s.string() });
const hops = async (): Promise<void> => {
  for (let i = 0; i < 12; i++) await Promise.resolve();
};

const codeOf = (e: unknown): unknown => (typeof e === "object" && e !== null ? Reflect.get(e, "code") : undefined);

async function serve(where: "loader" | "component", v: string) {
  const lines: string[] = [];
  const ctx = createCtx({ mode: "sim", seed: SEED });
  const calls = { work: 0, rendered: 0 };
  const thrown: unknown[] = [];
  const work = async (): Promise<void> => {
    calls.work++;
  };
  const routes = manifest(appContract, {
    "app.t": {
      component: (): Node => {
        calls.rendered++;
        if (where === "component") task(ctx, work);
        return document.createElement("p");
      },
      loader: loader(appContract, "app.t", { output: Out }, () => {
        if (where === "loader") {
          try {
            scope(() => task(ctx, work));
          } catch (e) {
            thrown.push(e);
            throw e;
          }
        }
        return Promise.resolve(ok({ v }));
      }),
    },
  });
  const app = await createApp({
    topology: topology({ web: { modules: ["app"], adapter: "node" } }),
    routes,
    ctx,
    mode: "production",
    log: { format: "json", write: (l: string) => void lines.push(l) },
  });
  const res = await app.fetch(new Request("http://localhost/t", { headers: { accept: "text/html" } }));
  await res.text();
  await hops();
  const diags = lines
    .map((l): unknown => JSON.parse(l))
    .filter((r) => typeof r === "object" && r !== null && Reflect.get(r, "kind") === "diag");
  return { status: res.status, calls, thrown, diags };
}

describe("k.reactive Tasks: a task does not exist on a server", () => {
  it("`task(ctx, work)` inside `scope(fn)` in a loader throws E1209, the request answers 500 with one `keel.unexpected` diag, and `work` is never called", async () => {
    await fc.assert(
      fc.asyncProperty(fc.stringMatching(/^[a-z]{1,8}$/), async (v) => {
        const r = await serve("loader", v);
        expect(r.thrown).toHaveLength(1);
        expect(codeOf(r.thrown[0])).toBe("E1209");
        expect(r.status).toBe(500);
        expect(r.diags).toHaveLength(1);
        expect(Reflect.get(r.diags[0] ?? {}, "code")).toBe("keel.unexpected");
        expect(r.calls.work).toBe(0);
      }),
      { seed: SEED, numRuns: 8 },
    );
  });

  it("in a component the server renders into a document `task` throws nothing and `work` is never called", async () => {
    const r = await serve("component", "x");
    expect(r.status).toBe(200);
    expect(r.calls.rendered).toBeGreaterThan(0);
    expect(r.diags).toEqual([]);
    expect(r.calls.work).toBe(0);
  });

  it("the server's 500 `diag` holds the message `task where no page runs: await the work, enqueue a job, use a runner, or start it in the client entry or a component`", async () => {
    const r = await serve("loader", "x");
    expect(r.diags).toHaveLength(1);
    expect(JSON.stringify(r.diags[0])).toContain(
      "task where no page runs: await the work, enqueue a job, use a runner, or start it in the client entry or a component",
    );
  });
});
