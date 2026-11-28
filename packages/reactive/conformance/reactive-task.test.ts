import { setImmediate } from "node:timers";
// Spec: k.task, clause "In a component, `task(ctx, async (signal) => { await ctx.clock.after(10, signal); n.set(1) })` sets nothing in the render's commit and sets `n` to 1 once the clock passes 10 ms; disposing the component first aborts `signal`, and `n` stays 0."
// Spec: k.task, clause "A task whose work rejects with `Error('x')` inside a `Boundary` renders the Boundary's fallback with `keel.unexpected`; inside `scope(fn, { onError })` calls `onError` once; in a scope made where none runs, with no `onError`, reports one `{ kind: 'error' }` event to the observers of `ctx`; in each case no `unhandledRejection` listener of the process is called."
// Spec: k.task, clause "A rejection of a task's work with `Error('late')` after its scope is disposed reaches no `onError` and no Boundary and is one `error` event to the observers of `ctx`, message `Error: late`; a rejection with the task's `signal.reason` after the abort is none, and so are one with `new Error('load failed', { cause: signal.reason })` and one with a `DOMException` named `AbortError` that is not `signal.reason`; `new Error('other')` thrown after the abort, and that `DOMException` thrown before it, are one `error` event each."
// Spec: k.task, clause "A task inside `scope(fn, { onError })` whose `onError` throws `Error('again')` on the work's rejection gives one `error` event to the observers of `ctx`, message `Error: again`, and calls no `unhandledRejection` listener."
// Spec: k.task, clause "`task(ctx, work)` where no scope runs throws E1203 and never calls `work`; `work` calling `owner()` before its first `await` gets the scope `task` was called in."
// Seed: 1337 (fc.assert below). The simulate clause is asserted in packages/testing/conformance/task-simulate.test.ts, the Boundary half of the rejection clause and the late rejection's "no Boundary" in packages/runtime-dom/conformance/task-boundary.test.ts, the server clause in packages/server/conformance/task-on-server.test.ts, E1209's check half in packages/check/conformance/E1209-task-on-server.test.ts: @keel/reactive imports neither package. A component here is a `scope(fn)` that owns the task.
// Time: no real timers; the sim clock of `createCtx({ mode: "sim" })` moves with `advance`, and a macrotask turn is `setImmediate` of node:timers.
import "@keel/ctx/sim";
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
  scope(
    () => {
      out.push(signal(0));
    },
    { detached: true },
  );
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
    scope(
      () => {
        effect(() => {
          n.get();
          reads++;
        });
        task(ctx, async (sig) => {
          await ctx.clock.after(10, sig);
          n.set(1);
        });
      },
      { detached: true },
    );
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
        scope(
          () => {
            task(ctx, async (sig) => {
              await ctx.clock.after(delay, sig);
              n.set(1);
            });
          },
          { detached: true },
        );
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
        const s = scope(
          () => {
            task(ctx, async (sig) => {
              seen.push(sig);
              await ctx.clock.after(delay, sig);
              n.set(1);
            });
          },
          { detached: true },
        );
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
    const s = scope(
      () => {
        owner()?.onDispose(() => order.push(`hook aborted=${String(sig?.aborted)}`));
        task(ctx, (given) => {
          sig = given;
          given.addEventListener("abort", () => order.push("abort"));
          return new Promise<void>(() => {});
        });
      },
      { detached: true },
    );
    await hops();
    s.dispose();
    expect(order).toEqual(["abort", "hook aborted=true"]);
  });

  test("`work` runs in a microtask after the call, not during it", async () => {
    const ctx = simCtx();
    let calls = 0;
    scope(
      () => {
        task(ctx, async () => {
          calls++;
        });
        expect(calls).toBe(0);
      },
      { detached: true },
    );
    expect(calls).toBe(0);
    await hops(2);
    expect(calls).toBe(1);
  });

  test("a task whose work rejects with `Error('x')` inside `scope(fn, { onError })` calls `onError` once, and no `unhandledRejection` listener of the process is called", async () => {
    const ctx = simCtx();
    const seen: unknown[] = [];
    const events: CtxEvent[] = [];
    observe(ctx, ["error"], (e) => events.push(e));
    scope(
      () => {
        task(ctx, async () => {
          throw new Error("x");
        });
      },
      { detached: true, onError: (e) => seen.push(e) },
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
    observe(ctx, ["error"], (e) => events.push(e));
    scope(
      () => {
        task(ctx, async () => {
          throw new Error("x");
        });
      },
      { detached: true },
    );
    await hops();
    await turn();
    const errors = errorEvents(events);
    expect(errors).toHaveLength(1);
    const ev = errors[0];
    expect(ev).toMatchObject({
      kind: "error",
      error: { code: "keel.unexpected", message: "Error: x", data: { at: "" } },
    });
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
          { detached: true, onError: (e) => outer.push(e) },
        );
        await hops();
        expect(inner).toHaveLength(1);
        expect(outer).toHaveLength(0);
      }),
      { seed: SEED, numRuns: 15 },
    );
  });

  test("A rejection of a task's work with `Error('late')` after its scope is disposed reaches no `onError` and is one `error` event to the observers of `ctx`, message `Error: late`, and no `unhandledRejection` listener is called", async () => {
    for (const withOnError of [true, false]) {
      const ctx = simCtx();
      const seen: unknown[] = [];
      const events: CtxEvent[] = [];
      observe(ctx, ["error"], (e) => events.push(e));
      let reject: (e: unknown) => void = () => {};
      const work = (): Promise<void> =>
        new Promise<void>((_, r) => {
          reject = r;
        });
      const s = scope(
        () => {
          task(ctx, work);
        },
        withOnError ? { onError: (e) => seen.push(e), detached: true } : { detached: true },
      );
      await hops();
      s.dispose();
      reject(new Error("late"));
      await hops();
      await turn();
      expect(seen).toEqual([]);
      const errors = errorEvents(events);
      expect(errors).toHaveLength(1);
      expect(errors[0]).toMatchObject({ kind: "error", error: { code: "keel.unexpected", message: "Error: late" } });
      expect(unhandled).toEqual([]);
    }
  });

  test("a late rejection is one `error` event whose message is `Error: <message>`, for any generated message and any generated delay in hops", async () => {
    await fc.assert(
      fc.asyncProperty(fc.stringMatching(/^[a-z]{1,10}$/), fc.integer({ min: 0, max: 5 }), async (msg, delay) => {
        const ctx = simCtx();
        const events: CtxEvent[] = [];
        observe(ctx, ["error"], (e) => events.push(e));
        const s = scope(
          () => {
            task(ctx, async (sig) => {
              await new Promise<void>((r) => sig.addEventListener("abort", () => r()));
              for (let i = 0; i < delay; i++) await Promise.resolve();
              throw new Error(msg);
            });
          },
          { detached: true },
        );
        await hops();
        s.dispose();
        await hops(delay + 8);
        await turn();
        const errors = errorEvents(events);
        expect(errors).toHaveLength(1);
        expect(errors[0]).toMatchObject({ error: { code: "keel.unexpected", message: `Error: ${msg}` } });
        expect(unhandled).toEqual([]);
      }),
      { seed: SEED, numRuns: 20 },
    );
  });

  test("a rejection with the task's `signal.reason` after the abort is none: no event, no `onError`, no `unhandledRejection`", async () => {
    for (const withOnError of [true, false]) {
      const ctx = simCtx();
      const seen: unknown[] = [];
      const events: CtxEvent[] = [];
      observe(ctx, ["error"], (e) => events.push(e));
      const s = scope(
        () => {
          task(
            ctx,
            (sig) =>
              new Promise<void>((_, rej) => {
                sig.addEventListener("abort", () => rej(sig.reason));
              }),
          );
        },
        withOnError ? { onError: (e) => seen.push(e), detached: true } : { detached: true },
      );
      await hops();
      s.dispose();
      await hops();
      await turn();
      expect(seen).toEqual([]);
      expect(errorEvents(events)).toEqual([]);
      expect(unhandled).toEqual([]);
    }
  });

  test("a rejection after the abort with `new Error('load failed', { cause: signal.reason })` is none: no event, no `onError`, no `unhandledRejection`", async () => {
    const ctx = simCtx();
    const events: CtxEvent[] = [];
    observe(ctx, ["error"], (e) => events.push(e));
    const seen: unknown[] = [];
    const s = scope(
      () => {
        task(
          ctx,
          (sig) =>
            new Promise<void>((_, rej) => {
              sig.addEventListener("abort", () => rej(new Error("load failed", { cause: sig.reason })));
            }),
        );
      },
      { detached: true, onError: (e) => seen.push(e) },
    );
    await hops();
    s.dispose();
    await hops();
    await turn();
    expect(seen).toEqual([]);
    expect(errorEvents(events)).toEqual([]);
    expect(unhandled).toEqual([]);
  });

  test("a rejection after the abort whose `cause` chain reaches `signal.reason` at any generated depth up to 8 is none", async () => {
    await fc.assert(
      fc.asyncProperty(fc.integer({ min: 1, max: 8 }), async (depth) => {
        const ctx = simCtx();
        const events: CtxEvent[] = [];
        observe(ctx, ["error"], (e) => events.push(e));
        const s = scope(
          () => {
            task(
              ctx,
              (sig) =>
                new Promise<void>((_, rej) => {
                  sig.addEventListener("abort", () => {
                    let reason: unknown = sig.reason;
                    for (let i = 0; i < depth; i++) reason = new Error(`wrap ${String(i)}`, { cause: reason });
                    rej(reason);
                  });
                }),
            );
          },
          { detached: true },
        );
        await hops();
        s.dispose();
        await hops();
        await turn();
        expect(errorEvents(events), String(depth)).toEqual([]);
        expect(unhandled).toEqual([]);
      }),
      { seed: SEED, numRuns: 8 },
    );
  });

  test("`new Error('other')` thrown after the abort is one `error` event, also when its `cause` is not `signal.reason`", async () => {
    for (const withCause of [false, true]) {
      const ctx = simCtx();
      const events: CtxEvent[] = [];
      observe(ctx, ["error"], (e) => events.push(e));
      const s = scope(
        () => {
          task(
            ctx,
            (sig) =>
              new Promise<void>((_, rej) => {
                sig.addEventListener("abort", () =>
                  rej(withCause ? new Error("other", { cause: new Error("unrelated") }) : new Error("other")),
                );
              }),
          );
        },
        { detached: true },
      );
      await hops();
      s.dispose();
      await hops();
      await turn();
      const errors = errorEvents(events);
      expect(errors, String(withCause)).toHaveLength(1);
      expect(errors[0]).toMatchObject({ error: { code: "keel.unexpected", message: "Error: other" } });
    }
  });

  test("a rejection with a `DOMException` named `AbortError` that is not `signal.reason`, after the abort, is none: no event, no `onError`, no `unhandledRejection`", async () => {
    for (const withOnError of [true, false]) {
      const ctx = simCtx();
      const seen: unknown[] = [];
      const events: CtxEvent[] = [];
      observe(ctx, ["error"], (e) => events.push(e));
      const s = scope(
        () => {
          task(
            ctx,
            (sig) =>
              new Promise<void>((_, rej) => {
                sig.addEventListener("abort", () => rej(new DOMException("stopped", "AbortError")));
              }),
          );
        },
        withOnError ? { onError: (e) => seen.push(e), detached: true } : { detached: true },
      );
      await hops();
      s.dispose();
      await hops();
      await turn();
      expect(seen).toEqual([]);
      expect(errorEvents(events)).toEqual([]);
      expect(unhandled).toEqual([]);
    }
  });

  test("an `AbortError` named object reached by a `cause` chain of any generated depth up to 8 after the abort is none", async () => {
    await fc.assert(
      fc.asyncProperty(fc.integer({ min: 0, max: 7 }), async (depth) => {
        const ctx = simCtx();
        const events: CtxEvent[] = [];
        observe(ctx, ["error"], (e) => events.push(e));
        const s = scope(
          () => {
            task(
              ctx,
              (sig) =>
                new Promise<void>((_, rej) => {
                  sig.addEventListener("abort", () => {
                    let reason: unknown = new DOMException("stopped", "AbortError");
                    for (let i = 0; i < depth; i++) reason = new Error(`wrap ${String(i)}`, { cause: reason });
                    rej(reason);
                  });
                }),
            );
          },
          { detached: true },
        );
        await hops();
        s.dispose();
        await hops();
        await turn();
        expect(errorEvents(events)).toEqual([]);
      }),
      { seed: SEED, numRuns: 8 },
    );
  });

  test("a `DOMException` named `AbortError` thrown before the abort is one `error` event", async () => {
    const ctx = simCtx();
    const events: CtxEvent[] = [];
    observe(ctx, ["error"], (e) => events.push(e));
    scope(
      () => {
        task(ctx, () => Promise.reject(new DOMException("stopped", "AbortError")));
      },
      { detached: true },
    );
    await hops();
    await turn();
    const errors = errorEvents(events);
    expect(errors).toHaveLength(1);
    expect(errors[0]).toMatchObject({ error: { code: "keel.unexpected" } });
    expect(unhandled).toEqual([]);
  });

  test("a task's error is `keel.unexpected` with `String(reason)` as its message, for any generated reason", async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.oneof(
          fc.stringMatching(/^[a-z]{1,10}$/),
          fc.integer(),
          fc.constantFrom(null, undefined, true),
          fc.stringMatching(/^[a-z]{1,10}$/).map((m) => new Error(m)),
          fc.stringMatching(/^[a-z]{1,10}$/).map((m) => new TypeError(m)),
        ),
        async (reason) => {
          const ctx = simCtx();
          const events: CtxEvent[] = [];
          observe(ctx, ["error"], (e) => events.push(e));
          scope(
            () => {
              task(ctx, () => Promise.reject(reason));
            },
            { detached: true },
          );
          await hops();
          await turn();
          const errors = errorEvents(events);
          expect(errors).toHaveLength(1);
          expect(errors[0]).toMatchObject({ error: { code: "keel.unexpected", message: String(reason) } });
          expect(unhandled).toEqual([]);
        },
      ),
      { seed: SEED, numRuns: 30 },
    );
  });

  test("a task inside `scope(fn, { onError })` whose `onError` throws `Error('again')` on the work's rejection gives one `error` event to the observers of `ctx`, message `Error: again`, and calls no `unhandledRejection` listener", async () => {
    const ctx = simCtx();
    const events: CtxEvent[] = [];
    observe(ctx, ["error"], (e) => events.push(e));
    let calls = 0;
    scope(
      () => {
        task(ctx, async () => {
          throw new Error("x");
        });
      },
      {
        detached: true,
        onError: () => {
          calls++;
          throw new Error("again");
        },
      },
    );
    await hops();
    await turn();
    expect(calls).toBe(1);
    const errors = errorEvents(events);
    expect(errors).toHaveLength(1);
    expect(errors[0]).toMatchObject({ kind: "error", error: { code: "keel.unexpected", message: "Error: again" } });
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
        scope(
          () => {
            nest(depth);
          },
          { detached: true },
        );
        await hops();
        expect(made).toBeDefined();
        expect(seen).toBe(made);
      }),
      { seed: SEED, numRuns: 10 },
    );
  });
});

describe('k.reactive Tasks: every such report has `data.at` `""`', () => {
  test('every report of a task\'s error to `ctx` (no `onError`, a disposed scope, an `onError` that throws) has `data.at` `""`, for any generated message', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.constantFrom("none", "disposed", "throws"),
        fc.stringMatching(/^[a-z]{1,8}$/),
        async (how, msg) => {
          const ctx = simCtx();
          const events: CtxEvent[] = [];
          observe(ctx, ["error"], (e) => events.push(e));
          let reject: (e: unknown) => void = () => {};
          const pending = (): Promise<void> =>
            new Promise<void>((_, r) => {
              reject = r;
            });
          const s = scope(
            () => {
              task(
                ctx,
                how === "disposed"
                  ? pending
                  : async () => {
                      throw new Error(msg);
                    },
              );
            },
            how === "throws"
              ? {
                  onError: () => {
                    throw new Error(msg);
                  },
                  detached: true,
                }
              : { detached: true },
          );
          await hops();
          if (how === "disposed") {
            s.dispose();
            reject(new Error(msg));
          }
          await hops();
          await turn();
          const errors = errorEvents(events);
          expect(errors, how).toHaveLength(1);
          expect(errors[0], how).toMatchObject({ error: { code: "keel.unexpected", data: { at: "" } } });
        },
      ),
      { seed: SEED, numRuns: 30 },
    );
  });
});
