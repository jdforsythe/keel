import { setImmediate } from "node:timers";
// @vitest-environment happy-dom
// Spec: k.runtime, clause "After `resume` in a browser, `drop(save())` in a click handler, with `save` rejecting `Error('x')` and `function drop(_x: unknown): void {}`, gives an `['error']` observer on the ctx one `keel.unexpected` event with message `Error: x` and `data.at` `\"\"`, calls `reportError` zero times and leaves the `unhandledrejection` event's `defaultPrevented` false; after `dispose`, a second such rejection reaches no observer."
// Seed 1337 (the property below).
// NOT a real browser: this suite has no browser runner (no Chromium, no PromiseRejectionEvent in happy-dom). The harness plays the platform's step: `save()` makes a real rejected promise the app drops through `drop`; after a macrotask turn the harness dispatches the `unhandledrejection` event on `window` for it (`promise`, `reason`, cancelable) and reads `defaultPrevented` afterwards. Node's own process-level report is kept quiet by attaching a no-op handler to the promise, which the platform's look would not see as a handler in a browser. The real-rejection paths of a server, a command and a test are asserted in their own packages.
// "after `dispose`": `mount`'s returned function is `dispose`; `resume` returns none, so the dispose case runs through `mount`, the one that returns it.
// Time: no timers; a macrotask turn is `setImmediate` of node:timers.
import "@keel/ctx/sim";
import { type CtxEvent, createCtx, observe } from "@keel/ctx";
import { mount } from "@keel/runtime-dom";
import { clone, on, resume, template } from "@keel/runtime-dom/ops";
import fc from "fast-check";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { SEED, click, flush } from "./fixtures.ts";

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

function drop(_x: unknown): void {}
const HTML = '<div data-k-island="Form"><button id="go" data-k="go">x</button></div>';
const FormT = template(HTML);

/** The platform's look: after a turn, an `unhandledrejection` event for `p`; returns the event. */
async function platformLook(p: Promise<unknown>, reason: unknown): Promise<Event> {
  await turn();
  const ev = new Event("unhandledrejection", { cancelable: true });
  Object.defineProperty(ev, "promise", { value: p });
  Object.defineProperty(ev, "reason", { value: reason });
  window.dispatchEvent(ev);
  return ev;
}

function setup(msg: string, how: "resume" | "mount") {
  const ctx = createCtx({ mode: "sim", seed: SEED });
  const events: CtxEvent[] = [];
  observe(ctx, ["error"], (e) => {
    events.push(e);
  });
  const pending: { p: Promise<unknown>; reason: Error }[] = [];
  const save = (): Promise<void> => {
    const reason = new Error(msg);
    const p = Promise.reject(reason);
    p.catch(() => {});
    pending.push({ p, reason });
    return p;
  };
  const host = document.createElement("div");
  document.body.appendChild(host);
  const Form = (): Node => {
    const root = clone(FormT);
    on("go", "click", () => {
      drop(save());
    });
    return root;
  };
  let dispose: () => void = () => {};
  if (how === "resume") {
    host.innerHTML = `${HTML}<script type="application/json" id="k-state">${JSON.stringify({ stores: {}, islands: { Form: {} } })}</script>`;
    resume(host, { Form }, { ctx });
  } else {
    dispose = mount(Form, host, { ctx });
  }
  const go = host.querySelector("#go");
  if (go === null) throw new Error("fixture: no #go");
  return {
    events,
    pending,
    go,
    dispose,
    done: (): void => {
      dispose();
      host.remove();
    },
  };
}

const errorsOf = (events: readonly CtxEvent[]) => events.filter((e) => e.kind === "error");

describe("k.runtime Rejections", () => {
  test("After `resume` in a browser, `drop(save())` in a click handler gives an `['error']` observer on the ctx one `keel.unexpected` event with message `Error: x` and `data.at` `\"\"`, calls `reportError` zero times and leaves `defaultPrevented` false", async () => {
    const t = setup("x", "resume");
    click(t.go);
    for (let i = 0; i < 4; i++) await flush();
    const first = t.pending[0];
    if (first === undefined) throw new Error("fixture: handler did not run");
    const ev = await platformLook(first.p, first.reason);
    const errors = errorsOf(t.events);
    expect(errors).toHaveLength(1);
    expect(errors[0]).toMatchObject({ error: { code: "keel.unexpected", message: "Error: x", data: { at: "" } } });
    expect(reports).toEqual([]);
    expect(ev.defaultPrevented).toBe(false);
    t.done();
  });

  test("after `dispose`, a second such rejection reaches no observer", async () => {
    const t = setup("x", "mount");
    click(t.go);
    for (let i = 0; i < 4; i++) await flush();
    t.dispose();
    const first = t.pending[0];
    if (first === undefined) throw new Error("fixture: handler did not run");
    await platformLook(first.p, first.reason);
    expect(errorsOf(t.events)).toEqual([]);
    expect(reports).toEqual([]);
  });

  test("for any generated rejection message, one event carries `Error: <message>`, `data.at` is empty and `preventDefault` is never called", async () => {
    await fc.assert(
      fc.asyncProperty(fc.stringMatching(/^[a-z ]{1,12}$/), async (m) => {
        reports.length = 0;
        const t = setup(m, "resume");
        click(t.go);
        for (let i = 0; i < 4; i++) await flush();
        const first = t.pending[0];
        if (first === undefined) throw new Error("fixture: handler did not run");
        const ev = await platformLook(first.p, first.reason);
        const errors = errorsOf(t.events);
        expect(errors).toHaveLength(1);
        expect(errors[0]).toMatchObject({
          error: { code: "keel.unexpected", message: `Error: ${m}`, data: { at: "" } },
        });
        expect(ev.defaultPrevented).toBe(false);
        expect(reports).toEqual([]);
        t.done();
      }),
      { seed: SEED, numRuns: 8 },
    );
  });
});
