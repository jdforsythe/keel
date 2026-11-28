// Spec: k.task, clause "Disposing a component whose task awaits a promise that ignores `signal` and then calls `n.set(1)` and resolves `7` renders nothing more, reports nothing, and leaves `signal.aborted` true at the time the work resumes."
// Seed 1337 (the property below). A component here is a `scope(fn)` that owns the task and an `effect` reading `n`; the signal `n` is made in that scope.
// Time: no real timers; a macrotask turn is `setImmediate` of node:timers, and the promise the work awaits is resolved by hand.
import { setImmediate } from "node:timers";
import { createCtx, observe } from "@keel/ctx";
import type { CtxEvent } from "@keel/ctx";
import { effect, scope, signal, task } from "@keel/reactive";
import type { Signal } from "@keel/reactive";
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

describe("k.task Stopping: work that ignores `signal`", () => {
  test("disposing a component whose task awaits a promise that ignores `signal` and then calls `n.set(1)` and resolves `7` renders nothing more, reports nothing, and leaves `signal.aborted` true at the time the work resumes", async () => {
    await fc.assert(
      fc.asyncProperty(fc.integer({ min: 0, max: 6 }), async (extraHops) => {
        const ctx = createCtx({ mode: "sim", seed: SEED });
        const events: CtxEvent[] = [];
        observe(ctx, ["error"], (e) => events.push(e));
        let release: () => void = () => {};
        const gate = new Promise<void>((r) => {
          release = r;
        });
        let reads = 0;
        let n: Signal<number> | undefined;
        let abortedAtResume: boolean | undefined;
        let result: unknown;
        const s = scope(
          () => {
            n = signal(0);
            const count = n;
            effect(() => {
              count.get();
              reads++;
            });
            task(ctx, async (sig) => {
              await gate;
              abortedAtResume = sig.aborted;
              count.set(1);
              result = 7;
              return 7;
            });
          },
          { detached: true },
        );
        await hops();
        const readsBefore = reads;
        s.dispose();
        release();
        for (let i = 0; i < extraHops; i++) await Promise.resolve();
        await hops();
        await turn();
        expect(abortedAtResume, String(extraHops)).toBe(true);
        expect(result).toBe(7);
        expect(reads, "nothing rendered after dispose").toBe(readsBefore);
        expect(events.filter((e) => e.kind === "error")).toEqual([]);
        expect(unhandled).toEqual([]);
        expect(n).toBeDefined();
      }),
      { seed: SEED, numRuns: 8 },
    );
  });
});
