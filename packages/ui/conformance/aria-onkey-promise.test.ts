// @vitest-environment happy-dom
// Spec: k.aria, clause "An `onKey` returning a promise that rejects with `Error('x')` cancels the event and renders the nearest Boundary's fallback with `keel.unexpected`; one returning a promise that resolves cancels the event and renders no fallback."
// k.aria, Part "`onKey(key: KeyInput) => boolean | Promise<void>` runs on a delegated `keydown` (k.runtime). `KeyInput` is `{ key, shift, alt, mod }`: `key` the DOM `key`, `mod` Ctrl or Meta. True or a promise prevents the default and stops propagation, decided as the event dispatches; the part's Boundary takes the promise's rejection, as a handler's (k.fallbacks). A key that starts async work, an activation calling an app's `Handler`, returns that call's promise, else `true`."
// Seed: 1337. The `fire` form of the event runs under the harness (packages/std-headless/conformance); here the same `keydown` is dispatched on the element so the delegated table (k.runtime) is the path under test.
// ASSUMPTION: "decided as the event dispatches" is asserted as `defaultPrevented` read right after `dispatchEvent`, before the promise settles.
// ASSUMPTION: an activation key that calls an app's `Handler` returns that call's result, else `true`: the library line is `props.onSelect(k) ?? true`, so a `Handler` returning nothing gives `true` and one returning a promise gives it.
import { createCtx } from "@keel/ctx";
import { mount } from "@keel/runtime-dom";
import type { Handler } from "@keel/runtime-dom";
import { boundary, clone, template } from "@keel/runtime-dom/ops";
import { Part } from "@keel/ui/aria";
import fc from "fast-check";
import { afterEach, describe, expect, test } from "vitest";

const SEED = 1337;
const ctx = createCtx({ mode: "sim", seed: SEED });
type KeyInput = { key: string; shift: boolean; alt: boolean; mod: boolean };
type OnKey = (k: KeyInput) => boolean | Promise<void>;

const hosts: HTMLElement[] = [];
afterEach(() => {
  for (const h of hosts.splice(0)) h.remove();
});
const hops = async (n = 10): Promise<void> => {
  for (let i = 0; i < n; i++) await Promise.resolve();
};
const node = (html: string): Element => clone(template(html));

/** A listbox part under a Boundary whose fallback records what it caught. */
const setup = (onKey: OnKey) => {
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
        () => Part({ id: "lb", role: "listbox", label: "Fruit", onKey, children: () => "o" }),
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
  const el = host.querySelector('[id="lb"]');
  if (el === null) throw new Error("fixture: no #lb");
  const press = (key: string): KeyboardEvent => {
    const ev = new KeyboardEvent("keydown", { bubbles: true, cancelable: true, key });
    el.dispatchEvent(ev);
    return ev;
  };
  return { host, off, press, caught };
};

describe("k.aria: onKey returning a promise", () => {
  test("An `onKey` returning a promise that rejects with `Error('x')` cancels the event and renders the nearest Boundary's fallback with `keel.unexpected`", async () => {
    const { host, off, press, caught } = setup(() => Promise.reject(new Error("x")));
    const ev = press("Enter");
    expect(ev.defaultPrevented).toBe(true);
    await hops();
    expect(host.querySelector("#fell")).not.toBeNull();
    expect(caught).toHaveLength(1);
    expect(typeof caught[0] === "object" && caught[0] !== null && "code" in caught[0] && caught[0].code).toBe(
      "keel.unexpected",
    );
    off();
  });

  test("one returning a promise that resolves cancels the event and renders no fallback", async () => {
    const { host, off, press, caught } = setup(async () => {});
    const ev = press("Enter");
    expect(ev.defaultPrevented).toBe(true);
    await hops();
    expect(host.querySelector("#fell")).toBeNull();
    expect(caught).toEqual([]);
    off();
  });

  test("a promise counts as handled whatever key, and the event is cancelled as it dispatches, for generated keys and settle delays", async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.constantFrom("Enter", " ", "ArrowDown", "Home", "a", "Escape"),
        fc.integer({ min: 0, max: 5 }),
        fc.boolean(),
        async (key, delay, rejects) => {
          const { host, off, press } = setup(async () => {
            for (let i = 0; i < delay; i++) await Promise.resolve();
            if (rejects) throw new Error("x");
          });
          const ev = press(key);
          expect(ev.defaultPrevented).toBe(true);
          await hops(20);
          expect(host.querySelector("#fell") !== null).toBe(rejects);
          off();
          host.remove();
        },
      ),
      { seed: SEED, numRuns: 24 },
    );
  });

  test("an activation key returning `props.onSelect(k) ?? true` is handled for a `Handler` that returns nothing and for one that returns a promise, and a rejection reaches the Boundary", async () => {
    const results: readonly [string, Handler<[string]>, boolean][] = [
      ["sync", () => {}, false],
      ["async", async () => {}, false],
      ["async rejecting", async () => Promise.reject(new Error("x")), true],
    ];
    for (const [, onSelect, falls] of results) {
      const { host, off, press } = setup((k) => onSelect(k.key) ?? true);
      const ev = press("Enter");
      expect(ev.defaultPrevented).toBe(true);
      await hops(20);
      expect(host.querySelector("#fell") !== null).toBe(falls);
      off();
      host.remove();
    }
  });
});
