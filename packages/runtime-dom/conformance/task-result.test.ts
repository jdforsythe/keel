// @vitest-environment happy-dom
// Spec: k.failures, clause "A task whose work resolves to `err({ code: 'orders.locked', message: 'm', data: null })` inside a `Boundary` renders its fallback with `keel.unexpected` whose message is `orders.locked`; one that resolves to `ok(1)`, or to `7`, renders none."
// Seed 1337 (the property below). No real timers: microtask hops through `flush`.
// ASSUMPTION (spec silent): "renders its fallback with `keel.unexpected` whose message is `orders.locked`" is the one `CaughtError` the Boundary's fallback receives, code `keel.unexpected`, message `orders.locked`.
import "@keel/ctx/sim";
import { createCtx } from "@keel/ctx";
import { task } from "@keel/reactive";
import { mount } from "@keel/runtime-dom";
import { boundary, clone, template } from "@keel/runtime-dom/ops";
import { err, ok } from "@keel/schema";
import fc from "fast-check";
import { describe, expect, test } from "vitest";
import { SEED, flush } from "./fixtures.ts";

const node = (html: string): Element => clone(template(html));
type Caught = { code?: unknown; message?: unknown };
const asCaught = (e: unknown): Caught =>
  typeof e === "object" && e !== null ? { code: Reflect.get(e, "code"), message: Reflect.get(e, "message") } : {};

async function run(work: () => Promise<unknown>): Promise<{ caught: Caught[]; fell: boolean }> {
  const ctx = createCtx({ mode: "sim", seed: SEED });
  const caught: Caught[] = [];
  const host = document.createElement("div");
  const off = mount(
    () => {
      const root = node('<div id="root"><i id="mid"></i></div>');
      const mid = root.querySelector("#mid");
      if (mid === null) throw new Error("fixture: no #mid");
      boundary(
        mid,
        () => {
          task(ctx, work);
          return node('<p id="body">body</p>');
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
  for (let i = 0; i < 12; i++) await flush();
  const fell = host.querySelector("#fell") !== null;
  off();
  return { caught, fell };
}

describe("k.failures Owners' results: a task's failed Result", () => {
  test("A task whose work resolves to `err({ code: 'orders.locked', message: 'm', data: null })` inside a `Boundary` renders its fallback with `keel.unexpected` whose message is `orders.locked`", async () => {
    const r = await run(async () => err({ code: "orders.locked", message: "m", data: null }));
    expect(r.fell).toBe(true);
    expect(r.caught).toHaveLength(1);
    expect(r.caught[0]).toMatchObject({ code: "keel.unexpected", message: "orders.locked" });
  });

  test("one that resolves to `ok(1)`, or to `7`, renders none", async () => {
    for (const value of [ok(1), 7]) {
      const r = await run(async () => value);
      expect(r.fell, String(value)).toBe(false);
      expect(r.caught).toEqual([]);
    }
  });

  test("for any generated error code, the fallback's message is that code, and for any generated non-Result value there is none", async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.stringMatching(/^[a-z]{2,6}\.[a-z]{2,8}$/),
        fc.oneof(fc.integer(), fc.string(), fc.constant(undefined)),
        async (code, plain) => {
          const bad = await run(async () => err({ code, message: "m", data: null }));
          expect(bad.caught).toHaveLength(1);
          expect(bad.caught[0]).toMatchObject({ code: "keel.unexpected", message: code });
          const fine = await run(async () => plain);
          expect(fine.caught).toEqual([]);
        },
      ),
      { seed: SEED, numRuns: 10 },
    );
  });
});
