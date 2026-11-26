// @vitest-environment happy-dom
// k.errors Floating promises and Boundaries: a k.ui element's event handler is typed `void | Promise<void>` because the
// kernel owns the promise it returns. Per handler kind, an async handler whose promise rejects reaches the nearest
// Boundary (the root one under `mount`) as `keel.unexpected`, and the root fallback renders in place of the tree.
import type { CaughtError } from "@keel/runtime-dom";
import { mount } from "@keel/runtime-dom";
import { Button, Checkbox, Input, Select, TextArea } from "@keel/ui";
import { Part } from "@keel/ui/aria";
import { describe, expect, it } from "vitest";
import { testCtx } from "./testCtx.ts";

const flush = async (): Promise<void> => {
  for (let i = 0; i < 10; i++) await Promise.resolve();
};

/** An async handler that rejects after a microtask, as a handler awaiting a failed write does. */
const failing = async (): Promise<void> => {
  await Promise.resolve();
  throw new Error("handler failed");
};

/** Mounts `view`, sends `type` to the element `pick` finds, and returns the errors the root Boundary caught. */
async function caughtAfter(view: () => Node, pick: (host: HTMLElement) => Element | null, type: string) {
  const host = document.createElement("div");
  document.body.appendChild(host);
  const caught: CaughtError[] = [];
  const off = mount(view, host, { ctx: testCtx, onError: (e) => void caught.push(e) });
  const el = pick(host);
  expect(el).not.toBeNull();
  el?.dispatchEvent(new Event(type, { bubbles: type !== "focus" && type !== "blur" && type !== "cancel" }));
  await flush();
  const fallback = host.querySelector("[data-k-error]") !== null;
  off();
  host.remove();
  return { caught, fallback };
}

const KINDS: readonly (readonly [string, () => Node, (h: HTMLElement) => Element | null, string])[] = [
  ["Button onClick", () => Button({ onClick: failing, children: "Save" }), (h) => h.querySelector("button"), "click"],
  ["Input onInput", () => Input({ label: "Name", onInput: failing }), (h) => h.querySelector("input"), "input"],
  [
    "TextArea onInput",
    () => TextArea({ label: "Notes", onInput: failing }),
    (h) => h.querySelector("textarea"),
    "input",
  ],
  [
    "Select onChange",
    () => Select({ label: "Kind", options: [{ value: "a", label: "A" }], value: "a", onChange: failing }),
    (h) => h.querySelector("select"),
    "change",
  ],
  [
    "Checkbox onChange",
    () => Checkbox({ label: "Agree", onChange: failing }),
    (h) => h.querySelector("input"),
    "change",
  ],
  [
    "Part onClick",
    () => Part({ id: "b", role: "button", onClick: failing, children: () => "Go" }),
    (h) => h.querySelector("#b"),
    "click",
  ],
  [
    "Part onFocus",
    () => Part({ id: "b", role: "button", onFocus: failing, children: () => "Go" }),
    (h) => h.querySelector("#b"),
    "focus",
  ],
  [
    "Part onBlur",
    () => Part({ id: "b", role: "button", onBlur: failing, children: () => "Go" }),
    (h) => h.querySelector("#b"),
    "blur",
  ],
  [
    "Part slider onInput",
    () => Part({ id: "s", role: "slider", label: "Level", min: 0, max: 10, value: 4, onInput: failing }),
    (h) => h.querySelector("#s"),
    "input",
  ],
  [
    "Part radio onChange",
    () => Part({ id: "r", role: "radio", label: "A", name: "n", checked: false, value: "a", onChange: failing }),
    (h) => h.querySelector("#r"),
    "change",
  ],
  [
    "Part combobox onInput",
    () => Part({ id: "c", role: "combobox", label: "Find", expanded: false, controls: "l", onInput: failing }),
    (h) => h.querySelector("#c"),
    "input",
  ],
  [
    "Part dialog onDismiss",
    () =>
      Part({
        id: "d",
        role: "dialog",
        labelledBy: "d.t",
        open: false,
        onDismiss: failing,
        children: () => "Sure?",
      }),
    (h) => h.querySelector("dialog"),
    "cancel",
  ],
];

describe("k.ui handlers: a rejected promise a handler returns reaches the Boundary", () => {
  for (const [name, view, pick, type] of KINDS) {
    it(`${name}: an async handler that rejects is one keel.unexpected at the root Boundary, whose fallback renders`, async () => {
      const { caught, fallback } = await caughtAfter(view, pick, type);
      expect(caught.map((e) => e.code)).toEqual(["keel.unexpected"]);
      expect(fallback).toBe(true);
    });
  }

  it("negative: an async handler that resolves reaches no Boundary", async () => {
    const { caught, fallback } = await caughtAfter(
      () => Button({ onClick: () => Promise.resolve(), children: "Save" }),
      (h) => h.querySelector("button"),
      "click",
    );
    expect(caught).toEqual([]);
    expect(fallback).toBe(false);
  });
});
