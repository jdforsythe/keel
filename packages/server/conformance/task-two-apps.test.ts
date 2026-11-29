// @vitest-environment happy-dom
// Spec: k.task, clause "With two `createApp` apps made in one process, `task(ctx, work)` inside `scope(fn)` in a loader of the first throws E1209 after the second is made, and still after the second is closed."
// Seed: 1337 (the property below). Apps are `createApp` in production, as task-on-server.test.ts serves them.
// ASSUMPTION (spec silent): "throws E1209" is the loader catching the error `task` threw and recording its `code`, then rethrowing; the request answers 500 and `work` is never called.
// ASSUMPTION (spec silent): "closed" is `await app.close()`, which k.task names (`close()`).
import { createCtx } from "@keel/ctx";
import { scope, task } from "@keel/reactive";
import { loader, manifest } from "@keel/router";
import { contract } from "@keel/router/contract";
import { ok, s } from "@keel/schema";
import { topology } from "@keel/server";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { SEED } from "./fixtures.ts";
import { createAppLoose } from "./topology-fixtures.ts";

const appContract = contract("app", { "app.t": { path: "/t" } });
const Out = s.object({ v: s.string() });
const codeOf = (e: unknown): unknown => (typeof e === "object" && e !== null ? Reflect.get(e, "code") : undefined);

async function make() {
  const ctx = createCtx({ mode: "sim", seed: SEED });
  const thrown: unknown[] = [];
  const seen = { work: 0, thrown };
  const routes = manifest(appContract, {
    "app.t": {
      component: (): Node => document.createElement("p"),
      loader: loader(appContract, "app.t", { output: Out }, () => {
        try {
          scope(() =>
            task(ctx, async () => {
              seen.work++;
            }),
          );
        } catch (e) {
          seen.thrown.push(e);
          throw e;
        }
        return Promise.resolve(ok({ v: "x" }));
      }),
    },
  });
  const app = await createAppLoose({
    topology: topology({ web: { modules: ["app"], adapter: "node" } }),
    routes,
    ctx,
    mode: "production",
    log: { format: "json", write: () => {} },
  });
  const get = async (): Promise<number> => {
    const res = await app.fetch(new Request("http://localhost/t", { headers: { accept: "text/html" } }));
    await res.text();
    return res.status;
  };
  return { app, seen, get };
}

describe("k.task Where it runs: two apps in one process", () => {
  it("With two `createApp` apps made in one process, `task(ctx, work)` inside `scope(fn)` in a loader of the first throws E1209 after the second is made, and still after the second is closed", async () => {
    const first = await make();
    expect(await first.get()).toBe(500);
    const second = await make();
    expect(await first.get()).toBe(500);
    await second.app.close?.();
    expect(await first.get()).toBe(500);
    expect(first.seen.thrown.map(codeOf)).toEqual(["E1209", "E1209", "E1209"]);
    expect(first.seen.work).toBe(0);
    await first.app.close?.();
  });

  it("for any generated number of later apps made and closed in any order, the first app's loader still throws E1209", async () => {
    await fc.assert(
      fc.asyncProperty(fc.integer({ min: 1, max: 3 }), fc.boolean(), async (n, reverse) => {
        const first = await make();
        const later = [];
        for (let i = 0; i < n; i++) later.push(await make());
        expect(await first.get()).toBe(500);
        for (const a of reverse ? [...later].reverse() : later) await a.app.close?.();
        expect(await first.get()).toBe(500);
        expect(first.seen.thrown.map(codeOf)).toEqual(["E1209", "E1209"]);
        expect(first.seen.work).toBe(0);
        await first.app.close?.();
      }),
      { seed: SEED, numRuns: 4 },
    );
  });
});
