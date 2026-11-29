import { setImmediate } from "node:timers";
// @vitest-environment happy-dom
// Spec: k.task, clause "A task whose work rejects with `Error('x')` inside a `Boundary` renders the Boundary's fallback with `keel.unexpected`; inside `scope(fn, { onError })` calls `onError` once; in a scope made where none runs, with no `onError`, reports one `{ kind: 'error' }` event to the observers of `ctx`; in each case no `unhandledRejection` listener of the process is called."
// Spec: k.task, clause "A rejection of a task's work with `Error('late')` after its scope is disposed reaches no `onError` and no Boundary and is one `error` event to the observers of `ctx`, message `Error: late`; a rejection with the task's `signal.reason` after the abort is none, and so are one with `new Error('load failed', { cause: signal.reason })` and one with a `DOMException` named `AbortError` that is not `signal.reason`; `new Error('other')` thrown after the abort, and that `DOMException` thrown before it, are one `error` event each."
// Seed: 1337. The `onError` and observer halves of the clause are asserted in packages/reactive/conformance/reactive-task.test.ts (@keel/reactive cannot import this package); this file holds the Boundary half and the no-`unhandledRejection` bound for it.
import "@keel/ctx/sim";
import { createCtx, observe } from "@keel/ctx";
import type { CtxEvent } from "@keel/ctx";
import { task } from "@keel/reactive";
import { mount } from "@keel/runtime-dom";
import { boundary, clone, template } from "@keel/runtime-dom/ops";
import fc from "fast-check";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { SEED, flush } from "./fixtures.ts";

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

const node = (html: string): Element => clone(template(html));
const isCaught = (e: unknown): e is { code: string; data: { at: string } } =>
  typeof e === "object" && e !== null && "code" in e && typeof e.code === "string" && "data" in e;

describe("k.reactive: task inside a Boundary", () => {
  test("A task whose work rejects with `Error('x')` inside a `Boundary` renders the Boundary's fallback with `keel.unexpected`, and no `unhandledRejection` listener of the process is called", async () => {
    await fc.assert(
      fc.asyncProperty(fc.integer({ min: 0, max: 5 }), async (hopsBefore) => {
        const ctx = createCtx({ mode: "sim", seed: SEED });
        const caught: unknown[] = [];
        const host = document.createElement("div");
        const off = mount(
          () => {
            const root = node('<div id="root"><i id="mid"></i></div>');
            const mid = root.querySelector("#mid");
            if (mid === null) throw new Error("fixture: no #mid");
            boundary(
              mid,
              () => {
                task(ctx, async () => {
                  for (let i = 0; i < hopsBefore; i++) await Promise.resolve();
                  throw new Error("x");
                });
                return node('<p id="body">body</p>');
              },
              (e) => {
                caught.push(e);
                return node('<p id="fell">fell</p>');
              },
            );
            return root;
          },
          host,
          { ctx },
        );
        // the task starts in a microtask: the body is up and the fallback is not, so a throw from `task` itself is no pass
        expect(host.querySelector("#body")).not.toBeNull();
        expect(host.querySelector("#fell")).toBeNull();
        for (let i = 0; i < 12; i++) await flush();
        await turn();
        expect(host.querySelector("#fell")).not.toBeNull();
        expect(caught).toHaveLength(1);
        const e = caught[0];
        expect(isCaught(e) && e.code).toBe("keel.unexpected");
        expect(unhandled).toEqual([]);
        off();
      }),
      { seed: SEED, numRuns: 12 },
    );
  });

  test("A rejection of a task's work with `Error('late')` after its scope is disposed reaches no `Boundary`, and is one `error` event to the observers of `ctx`, message `Error: late`", async () => {
    {
      {
        const ctx = createCtx({ mode: "sim", seed: SEED });
        const events: CtxEvent[] = [];
        observe(ctx, ["error"], (e) => events.push(e));
        const caught: unknown[] = [];
        let reject: (e: unknown) => void = () => {};
        const host = document.createElement("div");
        const off = mount(
          () => {
            const root = node('<div id="root"><i id="mid"></i></div>');
            const mid = root.querySelector("#mid");
            if (mid === null) throw new Error("fixture: no #mid");
            boundary(
              mid,
              () => {
                task(
                  ctx,
                  () =>
                    new Promise<void>((_, r) => {
                      reject = r;
                    }),
                );
                return node('<p id="body">body</p>');
              },
              (e) => {
                caught.push(e);
                return node('<p id="fell">fell</p>');
              },
            );
            return root;
          },
          host,
          { ctx },
        );
        for (let i = 0; i < 4; i++) await flush();
        off();
        reject(new Error("late"));
        for (let i = 0; i < 12; i++) await flush();
        await turn();
        expect(caught).toEqual([]);
        expect(host.querySelector("#fell")).toBeNull();
        const errors = events.filter((e) => e.kind === "error");
        expect(errors).toHaveLength(1);
        expect(errors[0]).toMatchObject({ error: { code: "keel.unexpected", message: "Error: late" } });
        expect(unhandled).toEqual([]);
      }
    }
  });
});
