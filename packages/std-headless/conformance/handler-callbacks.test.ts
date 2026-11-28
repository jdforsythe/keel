import { setImmediate } from "node:timers";
// Spec: std.headless, clause "A `Menu` whose `onSelect` is `async () => { throw Error('x') }`: activating an item by click, or by Enter through `fire(id, { type: 'keydown', key: 'Enter' })`, renders the nearest Boundary's fallback with `keel.unexpected`, and the keydown is cancelled; `Listbox`, `Tabs` and `Combobox` `onChange` alike."
// std.headless, Values and state "Values are the app's: a widget reads them through a function (`selected`, `text`, `items`) and reports a change through a callback (`onChange`, `onSelect`, `onDismiss`, `onInput`), each a `Handler` (k.fallbacks) whose result the widget returns to the click or key that called it (k.aria `onKey`), so they live in a store, a form field, a signal or the route's search."
// Seed: 1337.
// @vitest-environment happy-dom
// Assumptions: the harness's `fire` sets a widget up (focus, opening); the activation itself is a DOM `click` or `keydown` dispatched on the element, so the event's `defaultPrevented` is readable as it dispatches ("the keydown is cancelled"). The widgets sit under a `Boundary` built with the `boundary` op, whose fallback records what it caught.
// Untestable here, one line: the callbacks `onDismiss` and `onInput` of the Values paragraph have no clause naming a rejection; their `Handler` type is asserted below by an `async` function being assignable.
import type { Ctx } from "@keel/ctx";
import type { Handler } from "@keel/runtime-dom";
import { boundary, clone, template } from "@keel/runtime-dom/ops";
import { s } from "@keel/schema";
import { Combobox, Listbox, Menu, Tabs, type Toaster } from "@keel/std-headless";
import { render } from "@keel/testing";
import fc from "fast-check";
import { describe, expect, expectTypeOf, test } from "vitest";
import { SEED, el, fruit, simCtx } from "./fixtures.ts";

const hops = async (n = 12): Promise<void> => {
  for (let i = 0; i < n; i++) await Promise.resolve();
  await new Promise<void>((r) => setImmediate(r));
};
const node = (html: string): Element => clone(template(html));
const reject = async (): Promise<void> => {
  throw new Error("x");
};

/** The widget `view` under a Boundary; `caught` holds what its fallback was given. */
const under = (view: (ctx: Ctx) => Node) => {
  const caught: unknown[] = [];
  const Comp = Object.assign(
    (_props: Record<string, never>, ctx: Ctx): Node => {
      const root = node('<div id="hh.root"><i id="hh.mid"></i></div>');
      const mid = root.querySelector('[id="hh.mid"]');
      if (mid === null) throw new Error("fixture: no anchor");
      boundary(
        mid,
        () => view(ctx),
        (e) => {
          caught.push(e);
          return node('<p id="hh.fell">fell</p>');
        },
      );
      return root;
    },
    { Props: s.object({}) },
  );
  const t = render(Comp, { props: {}, ctx: simCtx() });
  return { t, caught };
};
const keydown = (id: string, key: string): KeyboardEvent => {
  const target = el(id);
  if (target === null) throw new Error(`fixture: no #${id}`);
  const ev = new KeyboardEvent("keydown", { bubbles: true, cancelable: true, key });
  target.dispatchEvent(ev);
  return ev;
};
const click = (id: string): void => {
  const target = el(id);
  if (target === null) throw new Error(`fixture: no #${id}`);
  target.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
};
const isUnexpected = (e: unknown): boolean =>
  typeof e === "object" && e !== null && "code" in e && e.code === "keel.unexpected";

const menu = () =>
  under((c) =>
    Menu(
      {
        id: "mn",
        trigger: () => "File",
        items: () => [
          { key: "new", text: "New" },
          { key: "open", text: "Open" },
        ],
        onSelect: reject,
      },
      c,
    ),
  );
const openMenu = async (t: ReturnType<typeof menu>["t"]): Promise<void> => {
  await t.fire("mn.trigger", { type: "focus" });
  await t.fire("mn.trigger", { type: "keydown", key: "Enter" });
};

describe("std.headless: callbacks are Handlers whose promise reaches the kernel handler", () => {
  test("A `Menu` whose `onSelect` is `async () => { throw Error('x') }`: activating an item by click renders the nearest Boundary's fallback with `keel.unexpected`", async () => {
    const { t, caught } = menu();
    await openMenu(t);
    click("mn.item.new");
    await hops();
    expect(el("hh.fell")).not.toBeNull();
    expect(caught).toHaveLength(1);
    expect(isUnexpected(caught[0])).toBe(true);
    t.dispose();
  });

  test("a `Menu` item activated by Enter through `fire(id, { type: 'keydown', key: 'Enter' })` renders the fallback with `keel.unexpected`, and the keydown is cancelled", async () => {
    const { t, caught } = menu();
    await openMenu(t);
    const ev = keydown("mn.menu", "Enter");
    expect(ev.defaultPrevented).toBe(true);
    await hops();
    expect(el("hh.fell")).not.toBeNull();
    expect(caught).toHaveLength(1);
    expect(isUnexpected(caught[0])).toBe(true);
    t.dispose();
  });

  test("`Listbox` `onChange` alike: Space on the active option cancels the keydown and a rejection renders the fallback with `keel.unexpected`", async () => {
    const { t, caught } = under((c) =>
      Listbox(
        { id: "lb", label: "Fruit", options: () => fruit, mode: "single", selected: () => [], onChange: reject },
        c,
      ),
    );
    await t.fire("lb.list", { type: "focus" });
    const ev = keydown("lb.list", " ");
    expect(ev.defaultPrevented).toBe(true);
    await hops();
    expect(el("hh.fell")).not.toBeNull();
    expect(caught.every(isUnexpected) && caught.length === 1).toBe(true);
    t.dispose();
  });

  test("`Tabs` `onChange` alike: ArrowRight cancels the keydown and a rejection renders the fallback with `keel.unexpected`", async () => {
    const { t, caught } = under((c) =>
      Tabs(
        { id: "tb", label: "Fruit", tabs: () => fruit, selected: () => "apple", onChange: reject, panel: () => "p" },
        c,
      ),
    );
    await t.fire("tb.tab.apple", { type: "focus" });
    const ev = keydown("tb.tab.apple", "ArrowRight");
    expect(ev.defaultPrevented).toBe(true);
    await hops();
    expect(el("hh.fell")).not.toBeNull();
    expect(caught.every(isUnexpected) && caught.length === 1).toBe(true);
    t.dispose();
  });

  test("`Combobox` `onChange` alike: Enter on the active option cancels the keydown and a rejection renders the fallback with `keel.unexpected`", async () => {
    const { t, caught } = under((c) =>
      Combobox(
        { id: "cb", label: "Fruit", text: () => "", onInput: () => {}, options: () => fruit, onChange: reject },
        c,
      ),
    );
    await t.fire("cb.input", { type: "keydown", key: "ArrowDown" });
    const ev = keydown("cb.input", "Enter");
    expect(ev.defaultPrevented).toBe(true);
    await hops();
    expect(el("hh.fell")).not.toBeNull();
    expect(caught.every(isUnexpected) && caught.length === 1).toBe(true);
    t.dispose();
  });

  test("a callback that resolves, async or not, renders no fallback, for generated settle delays", async () => {
    await fc.assert(
      fc.asyncProperty(fc.integer({ min: 0, max: 4 }), fc.boolean(), async (delay, isAsync) => {
        const onSelect: Handler<[string]> = isAsync
          ? async () => {
              for (let i = 0; i < delay; i++) await Promise.resolve();
            }
          : () => {};
        const { t, caught } = under((c) =>
          Menu({ id: "mn", trigger: () => "File", items: () => [{ key: "new", text: "New" }], onSelect }, c),
        );
        await openMenu(t);
        click("mn.item.new");
        await hops();
        expect(el("hh.fell")).toBeNull();
        expect(caught).toEqual([]);
        t.dispose();
      }),
      { seed: SEED, numRuns: 10 },
    );
  });

  test("each callback prop, `onSelect`, `onChange`, `onInput` and `onDismiss`, is a `Handler`: an `async` function is assignable", () => {
    type Async<A extends unknown[]> = (...a: A) => Promise<void>;
    expectTypeOf<Async<[string]>>().toMatchTypeOf<Parameters<typeof Menu>[0]["onSelect"]>();
    expectTypeOf<Async<[readonly string[]]>>().toMatchTypeOf<Parameters<typeof Listbox>[0]["onChange"]>();
    expectTypeOf<Async<[string]>>().toMatchTypeOf<Parameters<typeof Tabs>[0]["onChange"]>();
    expectTypeOf<Async<[string]>>().toMatchTypeOf<Parameters<typeof Combobox>[0]["onChange"]>();
    expectTypeOf<Async<[string]>>().toMatchTypeOf<Parameters<typeof Combobox>[0]["onInput"]>();
    expectTypeOf<Async<[string]>>().toMatchTypeOf<Parameters<typeof Toaster>[0]["onDismiss"]>();
    expect(true).toBe(true);
  });
});
