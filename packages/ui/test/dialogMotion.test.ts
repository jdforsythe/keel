// @vitest-environment happy-dom
// A dialog's enter and exit (k.runtime Motion), with the platform's animations stood in for.
import { createCtx } from "@keel/ctx";
import { signal as newSignal, scope } from "@keel/reactive";
import { mount } from "@keel/runtime-dom";
import { Box, Button, Heading } from "@keel/ui";
import { Part } from "@keel/ui/aria";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

const owner = scope(() => undefined, { detached: true });
const signal = <T>(v: T) => owner.run(() => newSignal(v));

/** Each element's stand-in exit or enter animation, ended by the test. */
const ends = new Map<Element, () => void>();
beforeEach(() => {
  ends.clear();
  Reflect.defineProperty(Element.prototype, "getAnimations", {
    configurable: true,
    value(this: Element) {
      if (!this.hasAttribute("data-k-exiting") && !this.hasAttribute("data-k-entering")) return [];
      let end = (): void => {};
      const finished = new Promise<void>((resolve) => {
        end = resolve;
      });
      if (!ends.has(this)) ends.set(this, end);
      return [{ finished, effect: { getComputedTiming: () => ({ endTime: 1000 }) } }];
    },
  });
});
afterEach(() => {
  Reflect.deleteProperty(Element.prototype, "getAnimations");
});
const flush = async (): Promise<void> => {
  for (let i = 0; i < 10; i++) await Promise.resolve();
};

function app(ctx = createCtx({})) {
  const open = signal(false);
  const host = document.createElement("div");
  document.body.append(host);
  const dispose = mount(
    () =>
      Box({
        id: "page",
        children: () => [
          Button({ id: "remove", onClick: () => open.set(true), children: "Remove" }),
          Part({
            id: "confirm",
            role: "dialog",
            labelledBy: "confirm.title",
            open,
            onDismiss: () => open.set(false),
            enter: { name: "rise", duration: "base", ease: "out" },
            exit: { name: "sink", duration: "quick", ease: "in" },
            children: () => [
              Heading({ id: "confirm.title", level: 2, children: "Remove this item?" }),
              Button({ id: "keep", onClick: () => open.set(false), children: "Keep it" }),
            ],
          }),
        ],
      }),
    host,
    { ctx },
  );
  const dialog = host.querySelector("dialog");
  const remove = host.querySelector("#remove");
  if (!(dialog instanceof HTMLDialogElement) || !(remove instanceof HTMLElement)) throw new Error("no dialog");
  return {
    open,
    dialog,
    remove,
    stop: () => {
      dispose();
      host.remove();
    },
  };
}

describe("a dialog with enter and exit", () => {
  it("enters after showModal, and on close closes, moves focus and plays the exit on the closed dialog", async () => {
    const a = app();
    a.remove.focus();
    a.open.set(true);
    await flush();
    expect(a.dialog.open).toBe(true);
    expect(a.dialog.hasAttribute("data-k-entering")).toBe(true);
    ends.get(a.dialog)?.();
    await flush();
    expect(a.dialog.hasAttribute("data-k-entering")).toBe(false);
    ends.clear();
    a.open.set(false);
    await flush();
    expect(document.activeElement).toBe(a.remove);
    expect(a.dialog.open).toBe(false);
    expect(a.dialog.hasAttribute("inert")).toBe(true);
    expect(a.dialog.hasAttribute("data-k-exiting")).toBe(true);
    ends.get(a.dialog)?.();
    await flush();
    expect(a.dialog.open).toBe(false);
    expect(a.dialog.hasAttribute("inert")).toBe(false);
    expect(a.dialog.hasAttribute("data-k-exiting")).toBe(false);
    a.stop();
  });

  it("under a sim ctx closes in the commit, with no attribute set", async () => {
    const a = app(createCtx({ mode: "sim", seed: 1337 }));
    a.open.set(true);
    await flush();
    expect(a.dialog.hasAttribute("data-k-entering")).toBe(false);
    a.open.set(false);
    await flush();
    expect(a.dialog.open).toBe(false);
    expect(a.dialog.hasAttribute("inert")).toBe(false);
    a.stop();
  });
});
