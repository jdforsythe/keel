// @vitest-environment happy-dom
// Spec: k.failures, clause "`onClick: () => attempt(save, (x) => (x instanceof RangeError ? Busy.make({}) : undefined))` on a k.ui `Button`, `Busy` an `s.error`, clicked with `save` rejecting a `TypeError`, renders the nearest Boundary's fallback with `keel.unexpected` whose message is `keel.unexpected`; a handler returning `err({ code: 'orders.locked', message: 'm', data: null })` renders it with message `orders.locked`; one returning `ok(1)` renders none."
// Seed 1337 (the property below). The clause's `Button` is asserted in packages/ui/conformance/handler-result-boundary.test.ts (@keel/runtime-dom cannot import @keel/ui); here the same handlers are registered with `on`, a `Handler`'s other form (k.fallbacks Handlers).
// ASSUMPTION (spec silent): "renders the nearest Boundary's fallback" is the fallback's element in the host and the one `CaughtError` it was given; `data.at` of the caught error is the id `on` registered the handler under.
import { createCtx } from "@keel/ctx";
import { mount } from "@keel/runtime-dom";
import { boundary, clone, on, template } from "@keel/runtime-dom/ops";
import { attempt, err, ok, s as schema } from "@keel/schema";
import fc from "fast-check";
import { describe, expect, test } from "vitest";
import { SEED, click, flush } from "./fixtures.ts";

const Busy = schema.error("m.busy", schema.object({}));

const node = (html: string): Element => clone(template(html));
type Caught = { code?: unknown; message?: unknown; data?: unknown };
const asCaught = (e: unknown): Caught =>
  typeof e === "object" && e !== null
    ? { code: Reflect.get(e, "code"), message: Reflect.get(e, "message"), data: Reflect.get(e, "data") }
    : {};

const atOf = (d: unknown): unknown => (typeof d === "object" && d !== null ? Reflect.get(d, "at") : undefined);

function setup(handler: () => unknown) {
  const ctx = createCtx({ mode: "sim", seed: SEED });
  const caught: Caught[] = [];
  const host = document.createElement("div");
  document.body.appendChild(host);
  const off = mount(
    () => {
      const root = node('<div id="root"><i id="mid"></i></div>');
      const mid = root.querySelector("#mid");
      if (mid === null) throw new Error("fixture: no #mid");
      boundary(
        mid,
        () => {
          const r = node('<div><button id="go" data-k="go">x</button></div>');
          on("go", "click", handler);
          return r;
        },
        (e) => {
          caught.push(asCaught(e));
          return node('<p id="fell">fell</p>');
        },
      );
      return root;
    },
    host,
    { ctx },
  );
  const go = host.querySelector("#go");
  if (go === null) throw new Error("fixture: no #go");
  return {
    host,
    caught,
    fire: async (): Promise<void> => {
      click(go);
      for (let i = 0; i < 8; i++) await flush();
    },
    done: (): void => {
      off();
      host.remove();
    },
  };
}

describe("k.fallbacks Handlers: a `Handler`'s failed `Result` reaches its Boundary", () => {
  test("`() => attempt(save, (x) => (x instanceof RangeError ? Busy.make({}) : undefined))`, `Busy` an `s.error`, clicked with `save` rejecting a `TypeError` renders the nearest Boundary's fallback with `keel.unexpected` whose message is `keel.unexpected`", async () => {
    const save = (): Promise<void> => Promise.reject(new TypeError("no"));
    const s = setup(() => attempt(save, (x) => (x instanceof RangeError ? Busy.make({}) : undefined)));
    await s.fire();
    expect(s.host.querySelector("#fell")).not.toBeNull();
    expect(s.caught).toHaveLength(1);
    expect(s.caught[0]?.code).toBe("keel.unexpected");
    expect(s.caught[0]?.message).toBe("keel.unexpected");
    s.done();
  });

  test("a handler returning `err({ code: 'orders.locked', message: 'm', data: null })` renders it with message `orders.locked`, and a handler returning `ok(1)` renders none", async () => {
    const failed = setup(() => err({ code: "orders.locked", message: "m", data: null }));
    await failed.fire();
    expect(failed.host.querySelector("#fell")).not.toBeNull();
    expect(failed.caught).toHaveLength(1);
    expect(failed.caught[0]?.code).toBe("keel.unexpected");
    expect(failed.caught[0]?.message).toBe("orders.locked");
    expect(atOf(failed.caught[0]?.data)).toBe("go");
    failed.done();
    const fine = setup(() => ok(1));
    await fine.fire();
    expect(fine.host.querySelector("#fell")).toBeNull();
    expect(fine.caught).toEqual([]);
    fine.done();
  });

  test("for any generated code and any of the sync and promise forms, an `err` result reaches the Boundary with the code as its message, and an `ok` result with any value renders none", async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.stringMatching(/^[a-z]{2,6}\.[a-z]{2,8}$/),
        fc.constantFrom("sync", "promise"),
        fc.oneof(fc.integer(), fc.string(), fc.constant(null)),
        async (code, form, value) => {
          const wrap = (r: unknown): unknown => (form === "sync" ? r : Promise.resolve(r));
          const bad = setup(() => wrap(err({ code, message: "m", data: null })));
          await bad.fire();
          expect(bad.caught, `${code} ${form}`).toHaveLength(1);
          expect(bad.caught[0]?.message).toBe(code);
          bad.done();
          const good = setup(() => wrap(ok(value)));
          await good.fire();
          expect(good.caught, `${form} ok`).toEqual([]);
          good.done();
        },
      ),
      { seed: SEED, numRuns: 15 },
    );
  });
});
