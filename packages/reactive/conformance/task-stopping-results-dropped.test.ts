// k.task, Stopping "The kernel cannot stop running code: on dispose it aborts `signal`, drops the work's resolved value, reports its rejection as Failures says, and its later writes reach only disposed nodes, so nothing renders. After its owner stops, a task's results are dropped and its `signal` is aborted; work that should stop early reads `signal` or hands it to what it awaits."
// Seed 1337 (the properties below). A component here is a `scope(fn)` that owns the task, nested to a generated depth; stopping the owner is disposing the outermost scope.
// Time: no real timers; the promises the work awaits are resolved by hand.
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

/** `body` run inside `depth` nested scopes; returns the outermost scope. */
const nested = (depth: number, body: () => void) => {
  const level = (d: number): void => {
    if (d === 0) body();
    else scope(() => level(d - 1));
  };
  return scope(() => level(depth), { detached: true });
};

describe("k.task Stopping: after its owner stops", () => {
  test("after its owner stops, a task's results are dropped and its `signal` is aborted", async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.integer({ min: 0, max: 3 }),
        fc.constantFrom<unknown>(7, "x", null, { a: 1 }),
        async (depth, value) => {
          const ctx = createCtx({ mode: "sim", seed: SEED });
          const events: CtxEvent[] = [];
          observe(ctx, ["error"], (e) => events.push(e));
          let release: () => void = () => {};
          const gate = new Promise<void>((r) => {
            release = r;
          });
          const cell: { n?: Signal<number> } = {};
          let reads = 0;
          let abortedBefore: boolean | undefined;
          let abortedAfter: boolean | undefined;
          let resumed = false;
          const owner = nested(depth, () => {
            const n = signal(0);
            cell.n = n;
            effect(() => {
              n.get();
              reads++;
            });
            task(ctx, async (sig) => {
              abortedBefore = sig.aborted;
              await gate;
              resumed = true;
              abortedAfter = sig.aborted;
              cell.n?.set(1);
              return value;
            });
          });
          await hops();
          expect(abortedBefore).toBe(false);
          const readsBefore = reads;
          owner.dispose();
          release();
          await hops();
          expect(resumed, "the work still ran to its end").toBe(true);
          expect(abortedAfter, "signal aborted").toBe(true);
          expect(reads, "the write after the stop renders nothing").toBe(readsBefore);
          expect(
            events.filter((e) => e.kind === "error"),
            "the resolved value is reported nowhere",
          ).toEqual([]);
          expect(unhandled).toEqual([]);
        },
      ),
      { seed: SEED, numRuns: 12 },
    );
  });

  test("work that reads `signal` and stops early after its owner stops makes none of the writes it guards", async () => {
    await fc.assert(
      fc.asyncProperty(fc.integer({ min: 1, max: 5 }), fc.integer({ min: 0, max: 5 }), async (steps, stopAfter) => {
        const ctx = createCtx({ mode: "sim", seed: SEED });
        const gates: Array<() => void> = [];
        const writes: number[] = [];
        const s = scope(
          () => {
            task(ctx, async (sig) => {
              for (let i = 0; i < steps; i++) {
                await new Promise<void>((r) => gates.push(r));
                if (sig.aborted) return;
                writes.push(i);
              }
            });
          },
          { detached: true },
        );
        await hops();
        const stopAt = Math.min(stopAfter, steps);
        for (let i = 0; i < stopAt; i++) {
          gates[i]?.();
          await hops();
        }
        s.dispose();
        for (const g of gates) g();
        await hops();
        expect(writes).toEqual(Array.from({ length: stopAt }, (_, i) => i));
      }),
      { seed: SEED, numRuns: 20 },
    );
  });
});
