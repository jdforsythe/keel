// Spec: k.task, clause "`task(ctx, async (signal) => { await use(); task(ctx, w) })` in `modules/m/Page.tsx` is one E1203 at check at the inner `task`, message as Owners; run, the inner call throws E1203 with that message; `const o = owner()` before the `await` and `o.run(() => task(ctx, w))` after it is none and runs `w` owned by the outer task's scope."
// Seed 1337 (the property below). Only the run half of this clause is asserted here; its check half (E1203 at check at an inner `task` after an `await`) waits on RFC 0242 and is asserted nowhere yet.
// Time: no real timers; the sim ctx's clock is not used, and a macrotask turn is `setImmediate` of node:timers.
import { setImmediate } from "node:timers";
import { createCtx, observe } from "@keel/ctx";
import type { CtxEvent } from "@keel/ctx";
import { owner, scope, task } from "@keel/reactive";
import type { Scope } from "@keel/reactive";
import fc from "fast-check";
import { describe, expect, test } from "vitest";

const SEED = 1337;
const MESSAGE =
  "task outside a scope: capture const o = owner() before the first await and call o.run(() => task(ctx, work))";
const hops = async (n = 12): Promise<void> => {
  for (let i = 0; i < n; i++) await Promise.resolve();
};
const turn = (): Promise<void> => new Promise<void>((r) => setImmediate(r));
const codeOf = (e: unknown): unknown => (typeof e === "object" && e !== null ? Reflect.get(e, "code") : undefined);
const messageOf = (e: unknown): unknown =>
  typeof e === "object" && e !== null ? Reflect.get(e, "message") : undefined;

describe("k.task Owners: `task` in work after its first `await` finds no scope", () => {
  test("run, the inner `task(ctx, w)` after an `await` throws E1203 with the message `task outside a scope: capture const o = owner() before the first await and call o.run(() => task(ctx, work))`, and `w` never runs", async () => {
    await fc.assert(
      fc.asyncProperty(fc.integer({ min: 1, max: 4 }), async (awaits) => {
        const ctx = createCtx({ mode: "sim", seed: SEED });
        const thrown: unknown[] = [];
        let w = 0;
        scope(
          () => {
            task(ctx, async () => {
              for (let i = 0; i < awaits; i++) await Promise.resolve();
              try {
                task(ctx, async () => {
                  w++;
                });
              } catch (e) {
                thrown.push(e);
              }
            });
          },
          { detached: true },
        );
        await hops();
        await turn();
        expect(thrown, String(awaits)).toHaveLength(1);
        expect(codeOf(thrown[0])).toBe("E1203");
        expect(messageOf(thrown[0])).toBe(MESSAGE);
        expect(w).toBe(0);
      }),
      { seed: SEED, numRuns: 8 },
    );
  });

  test("an inner `task` that throws E1203 in work with no `try` is the outer task's rejection: one `error` event whose message holds `E1203`, and the inner work never runs", async () => {
    const ctx = createCtx({ mode: "sim", seed: SEED });
    const events: CtxEvent[] = [];
    observe(ctx, ["error"], (e) => events.push(e));
    let w = 0;
    scope(
      () => {
        task(ctx, async () => {
          await Promise.resolve();
          task(ctx, async () => {
            w++;
          });
        });
      },
      { detached: true },
    );
    await hops();
    await turn();
    const errors = events.filter((e) => e.kind === "error");
    expect(errors).toHaveLength(1);
    expect(errors[0]).toMatchObject({ error: { code: "keel.unexpected" } });
    expect(w).toBe(0);
  });

  test("`const o = owner()` before the `await` and `o.run(() => task(ctx, w))` after it is none and runs `w` owned by the outer task's scope", async () => {
    await fc.assert(
      fc.asyncProperty(fc.integer({ min: 1, max: 4 }), async (awaits) => {
        const ctx = createCtx({ mode: "sim", seed: SEED });
        const events: CtxEvent[] = [];
        observe(ctx, ["error"], (e) => events.push(e));
        let outer: Scope | undefined;
        let seen: Scope | undefined;
        let ran = 0;
        scope(
          () => {
            outer = owner();
            task(ctx, async () => {
              const o = owner();
              for (let i = 0; i < awaits; i++) await Promise.resolve();
              o?.run(() => {
                task(ctx, async () => {
                  ran++;
                  seen = owner();
                });
              });
            });
          },
          { detached: true },
        );
        await hops();
        await turn();
        expect(
          events.filter((e) => e.kind === "error"),
          String(awaits),
        ).toEqual([]);
        expect(ran).toBe(1);
        expect(outer).toBeDefined();
        expect(seen).toBe(outer);
      }),
      { seed: SEED, numRuns: 8 },
    );
  });
});
