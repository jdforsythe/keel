// Spec: k.sim, clause "A task whose work awaits `ctx.net.fetch(url, { signal })` on a sim ctx, its component disposed while the fetch waits, ends with the fetch rejected with `signal.reason`, the route not run and nothing reported."
// Seed 1337. A component here is a `scope(fn)` that owns the task; the route and the net delay are the sim ctx's own.
// ASSUMPTION (spec silent): the clause's `ctx.net.fetch(url, { signal })` is `ctx.net.fetch(new Request(url, { signal }))`, `fetch` taking a request.
// Time: no real timers; a macrotask turn is `setImmediate` of node:timers, and the sim clock only moves through `advance`.
import { setImmediate } from "node:timers";
import { createCtx, observe } from "@keel/ctx";
import type { CtxEvent } from "@keel/ctx";
import { scope, task } from "@keel/reactive";
import fc from "fast-check";
import { afterEach, beforeEach, describe, expect, test } from "vitest";

const SEED = 1337;
const hops = async (n = 12): Promise<void> => {
  for (let i = 0; i < n; i++) await Promise.resolve();
};
const turn = (): Promise<void> => new Promise<void>((r) => setImmediate(r));
const unhandled: unknown[] = [];
const onUnhandled = (reason: unknown): void => {
  unhandled.push(reason);
};
beforeEach(() => {
  unhandled.length = 0;
  process.on("unhandledRejection", onUnhandled);
});
afterEach(() => {
  process.off("unhandledRejection", onUnhandled);
});

describe("k.sim net: a task's fetch ends with its component", () => {
  test("a task whose work awaits `ctx.net.fetch(url, { signal })` on a sim ctx, its component disposed while the fetch waits, ends with the fetch rejected with `signal.reason`, the route not run and nothing reported", async () => {
    await fc.assert(
      fc.asyncProperty(fc.integer({ min: 1, max: 500 }), fc.integer({ min: 0, max: 600 }), async (delay, later) => {
        const ctx = createCtx({
          mode: "sim",
          seed: SEED,
          schedule: { net: [{ delay, fault: "none" }], storage: [], offline: [], plans: {} },
        });
        const calls: string[] = [];
        ctx.net.route("https://sim.example.test/*", (req) => {
          calls.push(req.url);
          return new Response("ok");
        });
        const events: CtxEvent[] = [];
        observe(ctx, ["error"], (e) => events.push(e));
        const rejected: unknown[] = [];
        let seen: AbortSignal | undefined;
        const s = scope(() => {
          task(ctx, async (signal) => {
            seen = signal;
            try {
              await ctx.net.fetch(new Request("https://sim.example.test/a", { signal }));
            } catch (e) {
              rejected.push(e);
              throw e;
            }
          });
        });
        await hops();
        s.dispose();
        await hops();
        expect(seen?.aborted).toBe(true);
        expect(rejected, `${String(delay)}`).toHaveLength(1);
        expect(rejected[0]).toBe(seen?.reason);
        ctx.clock.advance(delay + later);
        await hops();
        await turn();
        expect(calls).toEqual([]);
        expect(events).toEqual([]);
        expect(unhandled).toEqual([]);
      }),
      { seed: SEED, numRuns: 12 },
    );
  });
});
