// @vitest-environment happy-dom
// k.runtime, clause "A `dialog` or `alertdialog` `Part`: with `enter`, `open` true sets `data-k-entering` after `showModal()`; with `exit`, `open` false calls `close()` in the commit, moves focus as k.aria Behavior says, and plays the exit, bounded as above, on the closed dialog, `inert` and without `data-k-entering`, where it was open: a `dialog[data-k-exiting]` rule under every app rule gives it the user agent's `:modal` placement and the top `z-index`, 2147483647; out of the top layer it is topmost only in its stacking context, an ancestor's `transform`, `filter` or `contain` holds it, and its `::backdrop` goes at `close()`."
// Seed: 1337.
// Only the half a DOM without animations can show is asserted: with `exit`, `open` false calls `close()` once in the commit and focus goes to the element focused at open. That the closed dialog stays displayed where it was open (`position:fixed`, its open bounding box), `inert` and `data-k-exiting` until the exit ends, and the bound of delay plus duration plus one frame, need a real browser: packages/ui/conformance/motion-browser-dialog.test.ts.
// Assumed: `exit` is passed to `Part` as a prop, as k.aria Motion says it is for a `Part`.
import { createCtx } from "@keel/ctx";
import { scope, signal as newSignal } from "@keel/reactive";
import { mount } from "@keel/runtime-dom";
import { Part } from "@keel/ui/aria";
import { afterEach, describe, expect, test, vi } from "vitest";

const simCtx = createCtx({ mode: "sim", seed: 1337 });
const owner = scope(() => undefined, { detached: true });
const signal = <T>(v: T) => owner.run(() => newSignal(v));
const hosts: HTMLElement[] = [];
afterEach(() => {
  vi.restoreAllMocks();
  for (const h of hosts.splice(0)) h.remove();
});
const flush = async (): Promise<void> => {
  for (let i = 0; i < 10; i++) await Promise.resolve();
};

describe("k.runtime Motion: a dialog with `exit`", () => {
  for (const role of ["dialog", "alertdialog"] as const) {
    test(`a \`${role}\` Part with \`exit\`: \`open\` false calls \`close()\` once in the commit and focuses the element focused at open`, async () => {
      const before = document.createElement("button");
      document.body.appendChild(before);
      hosts.push(before);
      before.focus();
      const inner = document.createElement("button");
      inner.id = "first";
      const open = signal(false);
      const host = document.createElement("div");
      document.body.appendChild(host);
      hosts.push(host);
      const off = mount(
        () =>
          role === "dialog"
            ? Part({
                id: "dlg",
                role,
                labelledBy: "ttl",
                open,
                exit: { name: "fade", duration: "fast", ease: "out" },
                children: () => [inner],
              })
            : Part({
                id: "dlg",
                role,
                labelledBy: "ttl",
                describedBy: "dsc",
                open,
                exit: { name: "fade", duration: "fast", ease: "out" },
                children: () => [inner],
              }),
        host,
        { ctx: simCtx },
      );
      await flush();
      open.set(true);
      await flush();
      expect(document.activeElement).toBe(inner);
      const close = vi.spyOn(HTMLDialogElement.prototype, "close");
      open.set(false);
      await flush();
      expect(close).toHaveBeenCalledTimes(1);
      expect(document.activeElement).toBe(before);
      off();
    });
  }
});
