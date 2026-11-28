import { setImmediate } from "node:timers";
// @vitest-environment happy-dom
// Spec: k.ctx, clause "On a client ctx whose only observer is `observe(ctx, ['error'], () => { throw Error('obs') })`, a task's rejection with `Error('x')` calls `reportError` twice, with messages `Error: x` and `Error: obs`, and the observer once; a second `['error']` observer that returns still gets the event, and then `reportError` gets `Error: obs` alone."
// Spec: k.ctx, clause "An `observe(ctx, ['nav'], fn)` observer that throws `Error('n')` on a navigation gives `reportError` one `Error` with message `Error: n`, and no `error` event to any observer."
// Seed 1337 (the property below). This file is in runtime-dom because the client ctx is one `mount` or `resume` builds from the ctx it is given.
// ASSUMPTION (spec silent): the two `reportError` calls of the first clause are asserted as a set (their order is not stated); a thrown `Error('obs')` is reported with message `String(thrown)`, `Error: obs`.
// Time: no timers; a macrotask turn is `setImmediate` of node:timers.
import "@keel/ctx/sim";
import { type CtxEvent, createCtx, observe } from "@keel/ctx";
import { scope, task } from "@keel/reactive";
import { mount } from "@keel/runtime-dom";
import { clone, resume, template } from "@keel/runtime-dom/ops";
import fc from "fast-check";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { SEED, flush } from "./fixtures.ts";

const turn = (): Promise<void> => new Promise<void>((r) => setImmediate(r));
const realReport = Reflect.get(globalThis, "reportError");
const reports: unknown[] = [];
beforeEach(() => {
  reports.length = 0;
  Reflect.set(globalThis, "reportError", (e: unknown): void => {
    reports.push(e);
  });
});
afterEach(() => {
  Reflect.set(globalThis, "reportError", realReport);
});
const messages = (): unknown[] =>
  reports.map((e) => (typeof e === "object" && e !== null ? Reflect.get(e, "message") : undefined));

async function rejectX(ctx: ReturnType<typeof createCtx>): Promise<void> {
  mount(() => clone(template('<div id="root"></div>')), document.createElement("div"), { ctx });
  scope(
    () => {
      task(ctx, async () => {
        throw new Error("x");
      });
    },
    { detached: true },
  );
  for (let i = 0; i < 8; i++) await flush();
  await turn();
}

describe("k.ctx Reports: an observer's throw", () => {
  test("On a client ctx whose only observer is `observe(ctx, ['error'], () => { throw Error('obs') })`, a task's rejection with `Error('x')` calls `reportError` twice, with messages `Error: x` and `Error: obs`, and the observer once", async () => {
    const ctx = createCtx({ mode: "sim", seed: SEED });
    let calls = 0;
    observe(ctx, ["error"], () => {
      calls++;
      throw new Error("obs");
    });
    await rejectX(ctx);
    expect(calls).toBe(1);
    expect(reports).toHaveLength(2);
    expect(messages().slice().sort()).toEqual(["Error: obs", "Error: x"]);
  });

  test("a second `['error']` observer that returns still gets the event, and then `reportError` gets `Error: obs` alone", async () => {
    const ctx = createCtx({ mode: "sim", seed: SEED });
    const events: CtxEvent[] = [];
    observe(ctx, ["error"], () => {
      throw new Error("obs");
    });
    observe(ctx, ["error"], (e) => {
      events.push(e);
    });
    await rejectX(ctx);
    expect(events.filter((e) => e.kind === "error")).toHaveLength(1);
    expect(messages()).toEqual(["Error: obs"]);
  });

  test("An `observe(ctx, ['nav'], fn)` observer that throws `Error('n')` on a navigation gives `reportError` one `Error` with message `Error: n`, and no `error` event to any observer", () => {
    const ctx = createCtx({ mode: "sim", seed: SEED });
    const seen: CtxEvent[] = [];
    observe(ctx, ["nav"], () => {
      throw new Error("n");
    });
    observe(ctx, "*", (e) => {
      seen.push(e);
    });
    observe(ctx, ["error"], (e) => {
      seen.push(e);
    });
    const host = document.createElement("div");
    document.body.appendChild(host);
    const route = { id: "home", path: "/", href: "/", params: {}, search: {} };
    host.innerHTML = `<div data-k-island="Form"></div><script type="application/json" id="k-state">${JSON.stringify({ stores: {}, islands: { Form: {} }, route })}</script>`;
    resume(host, { Form: () => clone(template('<div data-k-island="Form"></div>')) }, { ctx });
    expect(reports).toHaveLength(1);
    expect(reports[0]).toBeInstanceOf(Error);
    expect(messages()).toEqual(["Error: n"]);
    expect(seen.some((e) => e.kind === "nav")).toBe(true);
    expect(seen.filter((e) => e.kind === "error")).toEqual([]);
    host.remove();
  });

  test("for any generated message, a throwing `nav` observer is reported once as `Error: <message>` and never as an `error` event", () => {
    fc.assert(
      fc.property(fc.stringMatching(/^[a-z]{1,10}$/), (m) => {
        reports.length = 0;
        const ctx = createCtx({ mode: "sim", seed: SEED });
        const seen: CtxEvent[] = [];
        observe(ctx, ["nav"], () => {
          throw new Error(m);
        });
        observe(ctx, "*", (e) => {
          seen.push(e);
        });
        const host = document.createElement("div");
        const route = { id: "home", path: "/", href: "/", params: {}, search: {} };
        host.innerHTML = `<div data-k-island="Form"></div><script type="application/json" id="k-state">${JSON.stringify({ stores: {}, islands: { Form: {} }, route })}</script>`;
        resume(host, { Form: () => clone(template('<div data-k-island="Form"></div>')) }, { ctx });
        expect(messages()).toEqual([`Error: ${m}`]);
        expect(seen.filter((e) => e.kind === "error")).toEqual([]);
      }),
      { seed: SEED, numRuns: 10 },
    );
  });
});
