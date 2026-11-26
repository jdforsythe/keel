import { setImmediate } from "node:timers";
// Spec: k.reactive, clause "In a component, `task(ctx, async (signal) => { await ctx.clock.after(10, signal); n.set(1) })` sets nothing in the render's commit and sets `n` to 1 once the clock passes 10 ms; disposing the component first aborts `signal`, and `n` stays 0."
// Spec: k.reactive, clause "A task whose work rejects with `Error('x')` inside a `Boundary` renders the Boundary's fallback with `keel.unexpected`; inside `scope(fn, { onError })` calls `onError` once; in a scope made where none runs, with no `onError`, reports one `{ kind: 'error' }` event to the observers of `ctx`; in each case no `unhandledRejection` listener of the process is called."
// Spec: k.reactive, clause "A rejection of a task's work after its scope is disposed reaches no `onError`, no Boundary and no observer."
// Spec: k.reactive, clause "`task(ctx, work)` where no scope runs throws E1203 and never calls `work`; `work` calling `owner()` before its first `await` gets the scope `task` was called in."
// k.reactive, Tasks "Disposing the scope aborts `signal` before its `onDispose` hooks run, and the work's settlement is not read after that. Its resolved value is dropped."
// k.reactive, Tasks "`work` runs in a microtask after the call, so a call in a render or an effect writes nothing in that commit, untracked, with that scope as `owner()` until its first `await`."
// Seed: 1337 (fc.assert below). The simulate clause is asserted in packages/testing/conformance/task-simulate.test.ts and the Boundary half of the rejection clause in packages/runtime-dom/conformance/task-boundary.test.ts: @keel/reactive imports neither package. A component here is a `scope(fn)` that owns the task.
// Time: no real timers; the sim clock of `createCtx({ mode: "sim" })` moves with `advance`, and a macrotask turn is `setImmediate` of node:timers.
import { createCtx, observe } from "@keel/ctx";
import type { CtxEvent } from "@keel/ctx";
import { effect, owner, scope, signal, task } from "@keel/reactive";
import type { Scope, Signal } from "@keel/reactive";
import fc from "fast-check";
import { afterEach, beforeEach, describe, expect, test } from "vitest";

const SEED = 1337;
const simCtx = () => createCtx({ mode: "sim", seed: SEED });
const hops = async (n = 8): Promise<void> => {
  for (let i = 0; i < n; i++) await Promise.resolve();
};
/** A macrotask turn: a process-level `unhandledRejection` is raised by here. */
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

/** A signal owned by a scope of its own, so it outlives the scope under test. */
const sig0 = (): Signal<number> => {
  const out: Signal<number>[] = [];
  scope(() => {
    out.push(signal(0));
  });
  const [s] = out;
  if (s === undefined) throw new Error("fixture: no signal");
  return s;
};
const errorEvents = (events: readonly CtxEvent[]): CtxEvent[] => events.filter((e) => e.kind === "error");

describe("k.reactive: task", () => {
  test("In a component, `task(ctx, async (signal) => { await ctx.clock.after(10, signal); n.set(1) })` sets nothing in the render's commit and sets `n` to 1 once the clock passes 10 ms", async () => {
    const ctx = simCtx();
    const n = sig0();
    let reads = 0;
    scope(() => {
      effect(() => {
        n.get();
        reads++;
      });
      task(ctx, async (sig) => {
        await ctx.clock.after(10, sig);
        n.set(1);
      });
    });
    expect(n.get()).toBe(0);
    expect(reads).toBe(1);
    await hops();
    expect(n.get()).toBe(0);
    ctx.clock.advance(9);
    await hops();
    expect(n.get()).toBe(0);
    ctx.clock.advance(1);
    await hops();
    expect(n.get()).toBe(1);
    expect(reads).toBe(2);
  });

  test("a task sets `n` once the clock reaches its generated delay, and not before", async () => {
    await fc.assert(
      fc.asyncProperty(fc.integer({ min: 1, max: 500 }), fc.integer({ min: 0, max: 500 }), async (delay, by) => {
        const ctx = simCtx();
        const n = sig0();
        scope(() => {
          task(ctx, async (sig) => {
            await ctx.clock.after(delay, sig);
            n.set(1);
          });
        });
        await hops();
        ctx.clock.advance(by);
        await hops();
        expect(n.get()).toBe(by >= delay ? 1 : 0);
      }),
      { seed: SEED, numRuns: 25 },
    );
  });

  test("disposing the component first aborts `signal`, and `n` stays 0", async () => {
    await fc.assert(
      fc.asyncProperty(fc.integer({ min: 1, max: 500 }), fc.integer({ min: 0, max: 600 }), async (delay, by) => {
        const ctx = simCtx();
        const n = sig0();
        const seen: AbortSignal[] = [];
        const s = scope(() => {
          task(ctx, async (sig) => {
            seen.push(sig);
            await ctx.clock.after(delay, sig);
            n.set(1);
          });
        });
        await hops();
        expect(seen).toHaveLength(1);
        expect(seen[0]?.aborted).toBe(false);
        s.dispose();
        expect(seen[0]?.aborted).toBe(true);
        ctx.clock.advance(by);
        await hops();
        expect(n.get()).toBe(0);
        await turn();
        expect(unhandled).toEqual([]);
      }),
      { seed: SEED, numRuns: 25 },
    );
  });

  test("disposing the scope aborts `signal` before its `onDispose` hooks run", async () => {
    const ctx = simCtx();
    const order: string[] = [];
    let sig: AbortSignal | undefined;
    const s = scope(() => {
      owner()?.onDispose(() => order.push(`hook aborted=${String(sig?.aborted)}`));
      task(ctx, (given) => {
        sig = given;
        given.addEventListener("abort", () => order.push("abort"));
        return new Promise<void>(() => {});
      });
    });
    await hops();
    s.dispose();
    expect(order).toEqual(["abort", "hook aborted=true"]);
  });

  test("`work` runs in a microtask after the call, not during it", async () => {
    const ctx = simCtx();
    let calls = 0;
    scope(() => {
      task(ctx, async () => {
        calls++;
      });
      expect(calls).toBe(0);
    });
    expect(calls).toBe(0);
    await hops(2);
    expect(calls).toBe(1);
  });

  test("a task whose work rejects with `Error('x')` inside `scope(fn, { onError })` calls `onError` once, and no `unhandledRejection` listener of the process is called", async () => {
    const ctx = simCtx();
    const seen: unknown[] = [];
    const events: CtxEvent[] = [];
    observe(ctx, (e) => events.push(e));
    scope(
      () => {
        task(ctx, async () => {
          throw new Error("x");
        });
      },
      { onError: (e) => seen.push(e) },
    );
    await hops();
    await turn();
    expect(seen).toHaveLength(1);
    expect(seen[0]).toBeInstanceOf(Error);
    expect(errorEvents(events)).toHaveLength(0);
    expect(unhandled).toEqual([]);
  });

  test("a task whose work rejects with `Error('x')` in a scope made where none runs, with no `onError`, reports one `{ kind: 'error' }` event to the observers of `ctx`, and no `unhandledRejection` listener of the process is called", async () => {
    const ctx = simCtx();
    const events: CtxEvent[] = [];
    observe(ctx, (e) => events.push(e));
    scope(() => {
      task(ctx, async () => {
        throw new Error("x");
      });
    });
    await hops();
    await turn();
    const errors = errorEvents(events);
    expect(errors).toHaveLength(1);
    const ev = errors[0];
    expect(ev).toMatchObject({ kind: "error", error: { code: "keel.unexpected", data: { at: "" } } });
    expect(unhandled).toEqual([]);
  });

  test("a task whose work rejects reaches the nearest `onError` up the scopes and no outer one, for any generated depth", async () => {
    await fc.assert(
      fc.asyncProperty(fc.integer({ min: 0, max: 4 }), async (depth) => {
        const ctx = simCtx();
        const inner: unknown[] = [];
        const outer: unknown[] = [];
        const nest = (d: number): void => {
          if (d === 0) {
            task(ctx, async () => {
              throw new Error("x");
            });
            return;
          }
          scope(() => nest(d - 1));
        };
        scope(
          () => {
            scope(() => nest(depth), { onError: (e) => inner.push(e) });
          },
          { onError: (e) => outer.push(e) },
        );
        await hops();
        expect(inner).toHaveLength(1);
        expect(outer).toHaveLength(0);
      }),
      { seed: SEED, numRuns: 15 },
    );
  });

  test("A rejection of a task's work after its scope is disposed reaches no `onError` and no observer", async () => {
    const ctx = simCtx();
    const seen: unknown[] = [];
    const events: CtxEvent[] = [];
    observe(ctx, (e) => events.push(e));
    let reject: (e: unknown) => void = () => {};
    const s = scope(
      () => {
        task(
          ctx,
          () =>
            new Promise<void>((_, r) => {
              reject = r;
            }),
        );
      },
      { onError: (e) => seen.push(e) },
    );
    await hops();
    s.dispose();
    reject(new Error("late"));
    await hops();
    await turn();
    expect(seen).toEqual([]);
    expect(errorEvents(events)).toEqual([]);
    expect(unhandled).toEqual([]);
  });

  test("A rejection of a task's work after its scope is disposed reaches no observer when the scope has no `onError`", async () => {
    const ctx = simCtx();
    const events: CtxEvent[] = [];
    observe(ctx, (e) => events.push(e));
    let reject: (e: unknown) => void = () => {};
    const s = scope(() => {
      task(
        ctx,
        () =>
          new Promise<void>((_, r) => {
            reject = r;
          }),
      );
    });
    await hops();
    s.dispose();
    reject(new Error("late"));
    await hops();
    await turn();
    expect(errorEvents(events)).toEqual([]);
    expect(unhandled).toEqual([]);
  });

  test("`task(ctx, work)` where no scope runs throws E1203 and never calls `work`", async () => {
    const ctx = simCtx();
    let calls = 0;
    let thrown: unknown;
    try {
      task(ctx, async () => {
        calls++;
      });
    } catch (e) {
      thrown = e;
    }
    expect(thrown).toBeInstanceOf(Error);
    expect(thrown instanceof Error && "code" in thrown ? thrown.code : undefined).toBe("E1203");
    await hops();
    await turn();
    expect(calls).toBe(0);
  });

  test("`work` calling `owner()` before its first `await` gets the scope `task` was called in", async () => {
    await fc.assert(
      fc.asyncProperty(fc.integer({ min: 0, max: 3 }), async (depth) => {
        const ctx = simCtx();
        let seen: Scope | undefined;
        let made: Scope | undefined;
        const nest = (d: number): Scope =>
          scope(() => {
            if (d > 0) {
              nest(d - 1);
              return;
            }
            made = owner();
            task(ctx, async () => {
              seen = owner();
              await Promise.resolve();
            });
          });
        nest(depth);
        await hops();
        expect(made).toBeDefined();
        expect(seen).toBe(made);
      }),
      { seed: SEED, numRuns: 10 },
    );
  });
});
