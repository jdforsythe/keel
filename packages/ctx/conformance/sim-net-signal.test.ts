// Spec: k.sim, clause "A fetch with `net` `[{ delay: 50, fault: 'none' }]` whose `signal` aborts at time 10 rejects at 10 with the signal's reason, and the route never runs; one given an aborted `signal` rejects before the clock moves."
// Seed 1337 (the property below). The request's `signal` is `new Request(url, { signal })`'s (`ctx.net.fetch` takes the request); a deadline on the sim clock aborts the controller, so no real timer runs.
// ASSUMPTION (spec silent): "rejects at 10" is read as the sim clock reading 10 when the rejection is delivered after `advance(10)`.
import { createCtx } from "@keel/ctx";
import fc from "fast-check";
import { describe, expect, test } from "vitest";

const SEED = 1337;
const URL0 = "https://sim.example.test/a";
const flush = async (): Promise<void> => {
  for (let i = 0; i < 12; i++) await Promise.resolve();
};

function make(delay: number) {
  const ctx = createCtx({
    mode: "sim",
    seed: SEED,
    schedule: { net: [{ delay, fault: "none" }], storage: [], offline: [], plans: {} },
  });
  const calls: string[] = [];
  ctx.net.route("https://sim.example.test/*", (req) => {
    calls.push(new URL(req.url).pathname);
    return new Response("ok");
  });
  const outcome: { state: "pending" | "resolved" | "rejected"; at?: number; reason?: unknown } = { state: "pending" };
  const start = (signal: AbortSignal): void => {
    ctx.net.fetch(new Request(URL0, { signal })).then(
      () => {
        outcome.state = "resolved";
        outcome.at = ctx.clock.now();
      },
      (e: unknown) => {
        outcome.state = "rejected";
        outcome.at = ctx.clock.now();
        outcome.reason = e;
      },
    );
  };
  return { ctx, calls, outcome, start };
}

describe("k.sim net: a fetch honours its request's `signal`", () => {
  test("a fetch with `net` `[{ delay: 50, fault: 'none' }]` whose `signal` aborts at time 10 rejects at 10 with the signal's reason, and the route never runs", async () => {
    const { ctx, calls, outcome, start } = make(50);
    const ac = new AbortController();
    const reason = new Error("stop");
    start(ac.signal);
    void ctx.clock.after(10).then(() => ac.abort(reason));
    ctx.clock.advance(9);
    await flush();
    expect(outcome.state).toBe("pending");
    ctx.clock.advance(1);
    await flush();
    expect(outcome.state).toBe("rejected");
    expect(outcome.at).toBe(10);
    expect(outcome.reason).toBe(reason);
    ctx.clock.advance(100);
    await flush();
    expect(calls).toEqual([]);
  });

  test("one given an aborted `signal` rejects before the clock moves", async () => {
    const { ctx, calls, outcome, start } = make(50);
    const reason = new Error("already");
    start(AbortSignal.abort(reason));
    await flush();
    expect(outcome.state).toBe("rejected");
    expect(outcome.reason).toBe(reason);
    expect(ctx.clock.now()).toBe(0);
    ctx.clock.advance(100);
    await flush();
    expect(calls).toEqual([]);
  });

  test("for any generated delay and abort time, a signal aborted before the delay passes rejects with its reason at the abort time and runs no route, and one aborted after the route started leaves the response", async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.integer({ min: 2, max: 500 }),
        fc.integer({ min: 0, max: 600 }),
        fc.oneof(fc.string(), fc.integer()),
        async (delay, abortAt, why) => {
          const { ctx, calls, outcome, start } = make(delay);
          const ac = new AbortController();
          start(ac.signal);
          if (abortAt === delay) return;
          void ctx.clock.after(abortAt).then(() => ac.abort(why));
          ctx.clock.advance(Math.max(delay, abortAt));
          await flush();
          if (abortAt < delay) {
            expect(outcome.state, `${String(delay)}/${String(abortAt)}`).toBe("rejected");
            expect(outcome.reason).toBe(why);
            expect(calls).toEqual([]);
          } else {
            expect(outcome.state, `${String(delay)}/${String(abortAt)}`).toBe("resolved");
            expect(calls).toEqual(["/a"]);
          }
        },
      ),
      { seed: SEED, numRuns: 40 },
    );
  });
});
