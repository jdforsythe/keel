// @vitest-environment happy-dom
// Spec: k.host-work, clause "With a `Host` inside a `Boundary`, a `mount` that calls `out.task(async () => { throw new Error('x') })` from a `click` listener on `node` renders the Boundary's fallback after one click, with `keel.unexpected` and `data.at` the element's id, and no `unhandledrejection` event fires on the window."
// Spec: k.host-work, clause "`out.task` whose work resolves to `err({ code: 'orders.locked', message: 'm', data: null })` renders that fallback with message `orders.locked`; one that resolves to `ok(1)`, or to `7`, renders none."
// Spec: k.host-work, clause "`work` is not called in the turn of `out.task(work)`: a write it makes before its first `await` is seen only after a microtask."
// Spec: k.host-work, clause "The `signal` that `work` gets is `out.signal`: removing the element through an `If` aborts it, and work that then rejects with `signal.reason` reports nothing."
// Spec: k.host-work, clause "`out.task(work)` called after `dispose` never calls `work` and reports nothing."
// Spec: k.host-work, clause "`out.task` called in `mount` itself, outside any listener, runs `work` once."
// k.host-work Harness "The harness never runs `code` (k.host-element), so no `out.task` runs under it": these cases drive `Host` with a resolved `hostCode` directly, as the neighbouring k.host-element files do, and never through `render`.
// Seed: 1337 (the property below). No real timer: frames are stepped by hand and microtasks through `flush`.
// "Reports nothing" is no fallback rendered and no `error` event at the ctx observers. The window's `unhandledrejection` listener is asserted silent; a rejection the process sees unhandled also fails the run under vitest.
// Lives in @keel/testing beside the k.host-element files: it needs @keel/ctx and the runtime together; the element is @keel/ui's.
import { observe } from "@keel/ctx";
import type { CtxEvent } from "@keel/ctx";
import { Boundary, If, mount } from "@keel/runtime-dom";
import { err, ok } from "@keel/schema";
import { Host, hostCode } from "@keel/ui";
import fc from "fast-check";
import { afterEach, describe, expect, test, vi } from "vitest";
import { cleanup, host, signal } from "./host-dom.ts";
import { Points, type PointsValue, SEED, flush, frames, simCtx } from "./host-support.ts";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

type Work = (signal: AbortSignal) => Promise<unknown>;
interface Out {
  emit(e: never): void;
  task(work: Work): void;
  signal: AbortSignal;
}
interface Caught {
  code: unknown;
  message: unknown;
  at: unknown;
}
const read = (e: unknown): Caught => {
  const get = (o: unknown, k: string): unknown => (typeof o === "object" && o !== null ? Reflect.get(o, k) : undefined);
  return { code: get(e, "code"), message: get(e, "message"), at: get(get(e, "data"), "at") };
};

/** A `Host` with id `h.chart` inside a `Boundary`, under an `If`; `onMount` is the body of `mount`. */
const stage = async (onMount: (node: HTMLElement, out: Out) => void) => {
  const f = frames();
  const ctx = simCtx();
  const events: CtxEvent[] = [];
  observe(ctx, "*", (e) => events.push(e));
  const caught: Caught[] = [];
  const outs: Out[] = [];
  const nodes: HTMLElement[] = [];
  const code = hostCode({
    mount(node: HTMLElement, _value: PointsValue, out: Out) {
      nodes.push(node);
      outs.push(out);
      onMount(node, out);
      return {};
    },
  });
  const on = signal(true);
  const root = host();
  mount(
    () =>
      Boundary({
        children: () =>
          If({
            get when() {
              return on.get();
            },
            children: () =>
              Host({
                id: "h.chart",
                role: "img",
                label: "Chart",
                input: Points,
                value: { points: [1] },
                code: () => Promise.resolve(code),
              }),
          }),
        fallback: (e: unknown) => {
          caught.push(read(e));
          const p = document.createElement("p");
          p.id = "h.fell";
          return p;
        },
      }),
    root,
    { ctx },
  );
  await flush();
  f.step();
  await flush();
  return {
    root,
    caught,
    outs,
    click: (): void => {
      nodes[0]?.dispatchEvent(new Event("click"));
    },
    remove: async (): Promise<void> => {
      on.set(false);
      await flush();
    },
    fell: (): boolean => root.querySelector("#h\\.fell") !== null,
    errors: (): CtxEvent[] => events.filter((e) => e.kind === "error"),
  };
};
/** A `mount` that starts `work` with `out.task` from a `click` listener on `node`. */
const onClick = (work: Work) => (node: HTMLElement, out: Out) => {
  node.addEventListener("click", () => out.task(work), { signal: out.signal });
};

describe("k.host-work: `out.task(work)` in host element code", () => {
  test("With a `Host` inside a `Boundary`, a `mount` that calls `out.task(async () => { throw new Error('x') })` from a `click` listener on `node` renders the Boundary's fallback after one click, with `keel.unexpected` and `data.at` the element's id, and no `unhandledrejection` event fires on the window", async () => {
    const unhandled: unknown[] = [];
    const seen = (e: unknown): void => {
      unhandled.push(e);
    };
    window.addEventListener("unhandledrejection", seen);
    const s = await stage(
      onClick(async () => {
        throw new Error("x");
      }),
    );
    expect(s.outs).toHaveLength(1);
    expect(s.fell()).toBe(false);
    s.click();
    await flush();
    await flush();
    window.removeEventListener("unhandledrejection", seen);
    expect(s.fell()).toBe(true);
    expect(s.caught).toHaveLength(1);
    expect(s.caught[0]?.code).toBe("keel.unexpected");
    expect(s.caught[0]?.at).toBe("h.chart");
    expect(unhandled).toEqual([]);
  });

  test("`out.task` whose work resolves to `err({ code: 'orders.locked', message: 'm', data: null })` renders that fallback with message `orders.locked`", async () => {
    const s = await stage(onClick(async () => err({ code: "orders.locked", message: "m", data: null })));
    s.click();
    await flush();
    await flush();
    expect(s.fell()).toBe(true);
    expect(s.caught).toHaveLength(1);
    expect(s.caught[0]).toMatchObject({ code: "keel.unexpected", message: "orders.locked", at: "h.chart" });
  });

  test("one that resolves to `ok(1)`, or to `7`, renders none", async () => {
    for (const value of [ok(1), 7]) {
      let calls = 0;
      const s = await stage(
        onClick(async () => {
          calls += 1;
          return value;
        }),
      );
      s.click();
      await flush();
      await flush();
      expect(calls, "the work ran").toBe(1);
      expect(s.fell()).toBe(false);
      expect(s.caught).toEqual([]);
      expect(s.errors()).toEqual([]);
      cleanup();
    }
  });

  test("for any generated error code, the fallback's message is that code, and for any generated value that is no `Result` there is none", async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.stringMatching(/^[a-z]{2,6}\.[a-z]{2,8}$/),
        fc.oneof(fc.integer(), fc.string(), fc.constant(undefined)),
        async (code, plain) => {
          const bad = await stage(onClick(async () => err({ code, message: "m", data: null })));
          bad.click();
          await flush();
          await flush();
          expect(bad.caught).toHaveLength(1);
          expect(bad.caught[0]).toMatchObject({ code: "keel.unexpected", message: code, at: "h.chart" });
          cleanup();
          let calls = 0;
          const fine = await stage(
            onClick(async () => {
              calls += 1;
              return plain;
            }),
          );
          fine.click();
          await flush();
          await flush();
          expect(calls).toBe(1);
          expect(fine.caught).toEqual([]);
          cleanup();
          vi.unstubAllGlobals();
        },
      ),
      { seed: SEED, numRuns: 10 },
    );
  });

  test("`work` is not called in the turn of `out.task(work)`: a write it makes before its first `await` is seen only after a microtask", async () => {
    const log: string[] = [];
    const s = await stage((node, out) => {
      node.addEventListener("click", () => {
        out.task(async () => {
          log.push("work");
        });
        log.push("after the call");
      });
    });
    s.click();
    expect(log).toEqual(["after the call"]);
    await flush();
    expect(log).toEqual(["after the call", "work"]);
  });

  test("The `signal` that `work` gets is `out.signal`: removing the element through an `If` aborts it, and work that then rejects with `signal.reason` reports nothing", async () => {
    const got: AbortSignal[] = [];
    let rejected = 0;
    const s = await stage(
      onClick(
        (sig) =>
          new Promise<never>((_resolve, reject) => {
            got.push(sig);
            sig.addEventListener("abort", () => {
              rejected += 1;
              reject(sig.reason);
            });
          }),
      ),
    );
    s.click();
    await flush();
    expect(got).toHaveLength(1);
    expect(got[0]).toBe(s.outs[0]?.signal);
    expect(got[0]?.aborted).toBe(false);
    await s.remove();
    await flush();
    expect(got[0]?.aborted).toBe(true);
    expect(rejected).toBe(1);
    expect(s.fell()).toBe(false);
    expect(s.caught).toEqual([]);
    expect(s.errors()).toEqual([]);
  });

  test("`out.task(work)` called after `dispose` never calls `work` and reports nothing", async () => {
    let calls = 0;
    const s = await stage(() => undefined);
    await s.remove();
    const out = s.outs[0];
    expect(out).toBeDefined();
    expect(out?.signal.aborted).toBe(true);
    out?.task(async () => {
      calls += 1;
      throw new Error("after dispose");
    });
    await flush();
    await flush();
    expect(calls).toBe(0);
    expect(s.fell()).toBe(false);
    expect(s.caught).toEqual([]);
    expect(s.errors()).toEqual([]);
  });

  test("`out.task` called in `mount` itself, outside any listener, runs `work` once", async () => {
    let calls = 0;
    const s = await stage((_node, out) => {
      out.task(async () => {
        calls += 1;
      });
    });
    await flush();
    expect(calls).toBe(1);
    expect(s.fell()).toBe(false);
    expect(s.caught).toEqual([]);
  });
});
