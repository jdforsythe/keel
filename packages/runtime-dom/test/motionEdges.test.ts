// @vitest-environment happy-dom
// Motion and unit edges (k.runtime Motion): under a sim ctx `playMotion` ends an element that writes motion at once,
// with no exit state, and elsewhere an exit sets `inert` with an empty value; `pausable` is one set per realm; a unit
// whose render throws a mismatch while not resuming reports it. The platform's animations are stood in for. Seed 1337.
import { createCtx } from "@keel/ctx";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { mount } from "../src/index.ts";
import { Mismatch } from "../src/internal/Mismatch.ts";
import { pausable } from "../src/internal/index.ts";
import { playMotion } from "../src/motion/index.ts";
import { clone, cond, template } from "../src/ops/index.ts";
import { SEED } from "./support.ts";

const BOX = template("<div><!----></div>");
const never = new Promise<void>(() => undefined);

beforeEach(() => {
  // happy-dom runs no CSS: an element with an exit class that is exiting has one animation that never ends here.
  Reflect.defineProperty(Element.prototype, "getAnimations", {
    configurable: true,
    value(this: Element) {
      const on = [...this.classList].some((c) => c.startsWith("k-exit-")) && this.hasAttribute("data-k-exiting");
      return on ? [{ finished: never, effect: { getComputedTiming: () => ({ endTime: 60_000 }) } }] : [];
    },
  });
});
afterEach(() => {
  Reflect.deleteProperty(Element.prototype, "getAnimations");
});

const exiting = (): Element => {
  const el = document.createElement("dialog");
  el.className = "k-exit-a";
  document.body.append(el);
  return el;
};

describe("playMotion", () => {
  it("under a sim ctx, an element with an exit ends at once and is never inert or exiting", () => {
    let play: ReturnType<typeof playMotion> | undefined;
    const host = document.createElement("div");
    const off = mount(
      () => {
        play = playMotion();
        return document.createElement("p");
      },
      host,
      { ctx: createCtx({ mode: "sim", seed: SEED }) },
    );
    const el = exiting();
    let done = 0;
    play?.(el, "exit", () => done++);
    expect(done).toBe(1);
    expect(el.hasAttribute("inert")).toBe(false);
    expect(el.hasAttribute("data-k-exiting")).toBe(false);
    off();
    el.remove();
  });

  it("outside a sim ctx an exit sets `inert` to the empty value and waits for its animation", () => {
    const play = playMotion();
    const el = exiting();
    let done = 0;
    play(el, "exit", () => done++);
    expect(el.getAttribute("inert")).toBe("");
    expect(el.hasAttribute("data-k-exiting")).toBe(true);
    expect(done).toBe(0);
    el.remove();
  });
});

describe("pausable", () => {
  it("every call gives the one set the realm shares", () => {
    const a = pausable();
    const el = document.createElement("div");
    a.add(el);
    expect(pausable()).toBe(a);
    expect(pausable().has(el)).toBe(true);
    expect(Reflect.get(globalThis, Symbol.for("keel.pausable"))).toBe(a);
  });
});

describe("a unit's render throwing a mismatch while not resuming", () => {
  it("reaches the Boundary as any throw does", () => {
    const caught: unknown[] = [];
    const thrown = new Mismatch("not resuming");
    const host = document.createElement("div");
    const off = mount(
      () => {
        const box = clone(BOX);
        const a = box.lastChild;
        if (a === null) throw new Error("fixture: no anchor");
        cond(
          a,
          () => true,
          () => {
            throw thrown;
          },
        );
        return box;
      },
      host,
      { ctx: createCtx({ mode: "sim", seed: SEED }), onError: (e) => void caught.push(e) },
    );
    expect(caught).toMatchObject([{ code: "keel.unexpected", message: "not resuming" }]);
    expect(host.querySelector("pre[data-k-error]")).not.toBeNull();
    off();
  });
});
