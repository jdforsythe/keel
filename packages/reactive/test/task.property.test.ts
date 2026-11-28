// k.reactive Tasks, over generated shapes. Seed 1337.
// A task in a scope nested `depth` deep, whose work waits on a gate the test settles, and a disposal of the outer
// scope at a generated point (before the work starts, while it waits, after it settled, or never). A rejection
// before the disposal reaches the nearest `onError` once (else the ctx's `error` report); after it, the ctx's report; the
// signal is aborted exactly when the scope was disposed while the work ran; the abort comes before the scope's hooks.
import { createCtx, observe } from "@keel/ctx";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { scope, task } from "../src/index.ts";
import type { Scope } from "../src/types/Scope.ts";

const SEED = 1337;
const settle = async (): Promise<void> => {
  for (let i = 0; i < 20; i++) await Promise.resolve();
};

/** When the outer scope is disposed: before the work starts, while it waits on the gate, after it settled, or never. */
type When = "before" | "during" | "after" | "never";
const when = fc.constantFrom<When>("before", "during", "after", "never");

describe("task", () => {
  it("property: a rejection before disposal reaches the nearest onError once; after it, the ctx; the abort matches", async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.integer({ min: 0, max: 4 }),
        fc.integer({ min: 0, max: 5 }),
        when,
        fc.boolean(),
        async (depth, handlerAt, at, rejects) => {
          const ctx = createCtx({ mode: "sim", seed: SEED });
          const events: string[] = [];
          const stop = observe(ctx, ["error"], (e) => {
            if (e.kind === "error") events.push(e.error.code);
          });
          const caught: number[] = [];
          const signals: AbortSignal[] = [];
          let open: (ok: boolean) => void = () => undefined;
          const gate = new Promise<boolean>((r) => {
            open = r;
          });
          let outer: Scope | undefined;
          const nest = (level: number): void => {
            const detached = level === 0;
            const opts = level === handlerAt ? { onError: () => void caught.push(level), detached } : { detached };
            const s = scope(() => {
              if (level < depth) nest(level + 1);
              else
                task(ctx, async (signal) => {
                  signals.push(signal);
                  if (!(await gate)) throw new Error("x");
                });
            }, opts);
            if (level === 0) outer = s;
          };
          nest(0);
          if (at === "before") outer?.dispose();
          await settle();
          if (at === "during") outer?.dispose();
          open(!rejects);
          await settle();
          if (at === "after") outer?.dispose();
          await settle();
          stop();
          expect(signals).toHaveLength(at === "before" ? 0 : 1);
          for (const s of signals) expect(s.aborted).toBe(at === "during");
          const reached = rejects && (at === "after" || at === "never");
          const nearest = handlerAt <= depth ? handlerAt : undefined;
          // A rejection after the disposal (not the cancellation itself) is reported to the ctx, not dropped.
          const late = rejects && at === "during";
          expect(caught).toEqual(reached && nearest !== undefined ? [nearest] : []);
          expect(events).toEqual(late || (reached && nearest === undefined) ? ["keel.unexpected"] : []);
        },
      ),
      { seed: SEED, numRuns: 120 },
    );
  });

  it("property: a disposal while the work runs aborts before the scope's hooks; one after it settled aborts nothing", async () => {
    await fc.assert(
      fc.asyncProperty(when, async (at) => {
        const ctx = createCtx({ mode: "sim", seed: SEED });
        const order: string[] = [];
        let open: () => void = () => undefined;
        const gate = new Promise<void>((r) => {
          open = r;
        });
        const s = scope(
          () => {
            task(ctx, async (signal) => {
              signal.addEventListener("abort", () => order.push("abort"));
              await gate;
              order.push("done");
            });
          },
          { detached: true },
        );
        s.onDispose(() => order.push("hook"));
        if (at === "before") s.dispose();
        await settle();
        if (at === "during") s.dispose();
        open();
        await settle();
        if (at === "after") s.dispose();
        await settle();
        const want = { before: ["hook"], during: ["abort", "hook", "done"], after: ["done", "hook"], never: ["done"] };
        expect(order).toEqual(want[at]);
      }),
      { seed: SEED, numRuns: 40 },
    );
  });
});
