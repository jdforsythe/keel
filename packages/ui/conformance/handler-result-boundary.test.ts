// @vitest-environment happy-dom
// Spec: k.failures, clause "`onClick: () => attempt(save, (x) => (x instanceof RangeError ? Busy.make({}) : undefined))` on a k.ui `Button`, `Busy` an `s.error`, clicked with `save` rejecting a `TypeError`, renders the nearest Boundary's fallback with `keel.unexpected` whose message is `keel.unexpected`; a handler returning `err({ code: 'orders.locked', message: 'm', data: null })` renders it with message `orders.locked`; one returning `ok(1)` renders none."
// Seed 1337 (the property below). `Button` is the k.ui element; its `onClick` is a `Handler`.
// ASSUMPTION (spec silent): "renders the nearest Boundary's fallback with `keel.unexpected`" is the fallback's element in the host and the one `CaughtError` it was given.
import { createCtx } from "@keel/ctx";
import { mount } from "@keel/runtime-dom";
import { boundary, clone, template } from "@keel/runtime-dom/ops";
import { attempt, err, ok, s as schema } from "@keel/schema";
import { Button } from "@keel/ui";
import fc from "fast-check";
import { afterEach, describe, expect, test } from "vitest";

const Busy = schema.error("m.busy", schema.object({}));

const SEED = 1337;
const ctx = createCtx({ mode: "sim", seed: SEED });
const hosts: HTMLElement[] = [];
afterEach(() => {
  for (const h of hosts.splice(0)) h.remove();
});
const hops = async (n = 10): Promise<void> => {
  for (let i = 0; i < n; i++) await Promise.resolve();
};
const node = (html: string): Element => clone(template(html));
const field = (e: unknown, k: string): unknown => (typeof e === "object" && e !== null ? Reflect.get(e, k) : undefined);

function setup(onClick: () => unknown) {
  const caught: unknown[] = [];
  const host = document.createElement("div");
  document.body.appendChild(host);
  hosts.push(host);
  const off = mount(
    () => {
      const root = node('<div id="root"><i id="mid"></i></div>');
      const mid = root.querySelector("#mid");
      if (mid === null) throw new Error("fixture: no #mid");
      boundary(
        mid,
        () => Button({ id: "go", onClick, children: "go" }),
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
  const go = host.querySelector('[id="go"]');
  if (go === null) throw new Error("fixture: no #go");
  return {
    host,
    caught,
    press: async (): Promise<void> => {
      go.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
      await hops();
    },
    off,
  };
}

describe("k.fallbacks Handlers: a `Button`'s `onClick` result", () => {
  test("`onClick: () => attempt(save, (x) => (x instanceof RangeError ? Busy.make({}) : undefined))` on a k.ui `Button`, `Busy` an `s.error`, clicked with `save` rejecting a `TypeError`, renders the nearest Boundary's fallback with `keel.unexpected` whose message is `keel.unexpected`", async () => {
    const save = (): Promise<void> => Promise.reject(new TypeError("no"));
    const s = setup(() => attempt(save, (x) => (x instanceof RangeError ? Busy.make({}) : undefined)));
    await s.press();
    expect(s.host.querySelector("#fell")).not.toBeNull();
    expect(s.caught).toHaveLength(1);
    expect(field(s.caught[0], "code")).toBe("keel.unexpected");
    expect(field(s.caught[0], "message")).toBe("keel.unexpected");
    s.off();
  });

  test("a handler returning `err({ code: 'orders.locked', message: 'm', data: null })` renders it with message `orders.locked`, and one returning `ok(1)` renders none", async () => {
    const failed = setup(() => err({ code: "orders.locked", message: "m", data: null }));
    await failed.press();
    expect(failed.host.querySelector("#fell")).not.toBeNull();
    expect(failed.caught).toHaveLength(1);
    expect(field(failed.caught[0], "message")).toBe("orders.locked");
    failed.off();
    const fine = setup(() => ok(1));
    await fine.press();
    expect(fine.host.querySelector("#fell")).toBeNull();
    expect(fine.caught).toEqual([]);
    fine.off();
  });

  test("for any generated error code, a failed `Result` returned from `onClick` as a value or as a promise renders the Boundary with that code as its message", async () => {
    await fc.assert(
      fc.asyncProperty(fc.stringMatching(/^[a-z]{2,6}\.[a-z]{2,8}$/), fc.boolean(), async (code, asPromise) => {
        const r = err({ code, message: "m", data: null });
        const s = setup(() => (asPromise ? Promise.resolve(r) : r));
        await s.press();
        expect(s.caught, code).toHaveLength(1);
        expect(field(s.caught[0], "message")).toBe(code);
        s.off();
      }),
      { seed: SEED, numRuns: 15 },
    );
  });
});
