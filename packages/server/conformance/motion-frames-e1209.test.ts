// @vitest-environment happy-dom
// k.motion, Choice: "`frames(ctx, step)` ... It is a task of the running scope (k.task): disposing the scope or `step` returning `false` stops it, and where no page runs it is E1209."
// k.task, Where it runs: "In a marked process `task` throws E1209 and never calls `work`, except while a server renders a document, where it does nothing."
// Seed: 1337 (fc.assert below). Built as task-on-server.test.ts builds its server: `createApp` in production, which marks the process a server; the loader catches the throw to read its code and rethrows it, so the 500 and the diag are the server's own.
// "Where no page runs" on a server is the loader (E1209) and, as for any task (k.task), a component the server renders into a document, where it does nothing: `step` is never called in either.
// Time: no timers; `step` is a counter, and the sim ctx's clock is moved past ten frames after the request so a running `frames` would have called it.
import { createCtx } from "@keel/ctx";
import { scope } from "@keel/reactive";
import { loader, manifest } from "@keel/router";
import { contract } from "@keel/router/contract";
import { ok, s } from "@keel/schema";
import { topology } from "@keel/server";
import { frames } from "@keel/ui";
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
  const calls = { step: 0, rendered: 0 };
  const thrown: unknown[] = [];
  const step = (): void => {
    calls.step++;
  };
  const routes = manifest(appContract, {
    "app.t": {
      component: (): Node => {
        calls.rendered++;
        if (where === "component") frames(ctx, step);
        return document.createElement("p");
      },
      loader: loader(appContract, "app.t", { output: Out }, () => {
        if (where === "loader") {
          try {
            scope(() => frames(ctx, step));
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
  ctx.clock.advance(160);
  await hops();
  const diags = lines
    .map((l): unknown => JSON.parse(l))
    .filter((r) => typeof r === "object" && r !== null && Reflect.get(r, "kind") === "diag");
  return { status: res.status, calls, thrown, diags };
}

describe("k.motion Choice: frames where no page runs", () => {
  it("`frames(ctx, step)` inside `scope(fn)` in a loader on a server throws E1209, the request answers 500 with one `keel.unexpected` diag, and `step` is never called", async () => {
    await fc.assert(
      fc.asyncProperty(fc.stringMatching(/^[a-z]{1,8}$/), async (v) => {
        const r = await serve("loader", v);
        expect(r.thrown).toHaveLength(1);
        expect(codeOf(r.thrown[0])).toBe("E1209");
        expect(r.status).toBe(500);
        expect(r.diags).toHaveLength(1);
        expect(Reflect.get(r.diags[0] ?? {}, "code")).toBe("keel.unexpected");
        expect(r.calls.step).toBe(0);
      }),
      { seed: SEED, numRuns: 8 },
    );
  });

  it("`frames(ctx, step)` in a component the server renders into a document throws nothing and `step` is never called", async () => {
    const r = await serve("component", "x");
    expect(r.status).toBe(200);
    expect(r.calls.rendered).toBeGreaterThan(0);
    expect(r.diags).toEqual([]);
    expect(r.calls.step).toBe(0);
  });
});
