// @vitest-environment node
// Spec: k.runtime, clause "In Chromium, a `dialog` `Part` with that `exit` and `open` from a signal: setting `open` false closes it and focuses the element focused at open in that commit, and the closed dialog is displayed with `inert` and `data-k-exiting` until its exit ends, then has neither and is not displayed."
// k.runtime, Motion: "A `dialog` or `alertdialog` `Part`: with `enter`, `open` true sets `data-k-entering` after `showModal()`; with `exit`, `open` false calls `close()` in the commit, moves focus as k.aria Behavior says, and plays the exit, bounded as above, on the closed dialog, which a `dialog[data-k-exiting]` rule keeps shown outside the top layer, `inert`."
// Seed: 1337 (no property: one dialog, one exit). Method: motion-browser-app.ts (the fixture built once by `keel build`, each case its own host and Chromium).
// The dialog `m.dlg` has `enter` appear and `exit` fade, each `slow` (1000 ms); `m.open` opens it and `m.dlg.close` sets `open` false.
// "In the commit" is read as: before any task runs after the click (the click and 50 microtasks in one evaluation, no frame).
// "Until its exit ends": every animation frame from the click until `data-k-exiting` goes shows the dialog connected, displayed and
// inert, and it goes no earlier than 1000 ms less one frame (16 ms) and 34 ms for when the class applies, and no later than 1000 ms plus
// one frame plus 600 ms of slack for a loaded shared machine: the clause's bound is delay plus duration plus one frame; the slack is
// stated, not tuned. "Is not displayed" afterwards: computed `display` `none`.
import { fixedTime } from "@keel/tooling/test-time";
import type { Page } from "playwright-core";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { cleanup, reasons } from "../../testing/conformance/e2e-support.ts";
import { BOUND, type K, type Run, buildMotion, withPage } from "./motion-browser-app.ts";

let built: { dir: string; run: Run } | undefined;
beforeAll(() => {
  built = buildMotion();
}, fixedTime(600_000));
afterAll(cleanup);

const dirOf = (): string => {
  expect(built?.run.status, reasons(built?.run)).toBe(0);
  return built?.dir ?? "";
};

const openDialog = async (page: Page): Promise<void> => {
  await page.evaluate(() => {
    const open = document.getElementById("m.open");
    if (!(open instanceof HTMLButtonElement)) throw new Error("no m.open");
    open.focus();
    open.click();
  });
  await page.waitForFunction(
    () => {
      const d = document.getElementById("m.dlg");
      return d instanceof HTMLDialogElement && d.open;
    },
    undefined,
    { timeout: BOUND },
  );
};

const entered = (page: Page) =>
  page.waitForFunction(() => document.getElementById("m.dlg")?.hasAttribute("data-k-entering") === false, undefined, {
    timeout: BOUND,
  });

describe("k.runtime Motion in Chromium: a dialog's enter and exit", () => {
  it(
    "A `dialog` `Part` with `enter`: `open` true sets `data-k-entering` after `showModal()` and its enter animation plays, and `data-k-entering` goes when it ends",
    async () => {
      await withPage(dirOf(), "/", {}, async (page) => {
        await openDialog(page);
        const seen = await page.evaluate(() => {
          const d = document.getElementById("m.dlg");
          if (!(d instanceof HTMLDialogElement)) return { entering: false, names: [] };
          return {
            entering: d.hasAttribute("data-k-entering"),
            names: d.getAnimations().map((a) => (a instanceof CSSAnimation ? a.animationName : "")),
          };
        });
        expect(seen.entering).toBe(true);
        expect(seen.names).toContain("k-appear");
        await entered(page);
      });
    },
    fixedTime(60_000),
  );

  it(
    "setting `open` false calls `close()` once in the commit and focuses the element focused at open, the page not inert, and the closed dialog is displayed with `inert` and `data-k-exiting` until its exit ends, then has neither and is not displayed",
    async () => {
      await withPage(dirOf(), "/", {}, async (page) => {
        await openDialog(page);
        await entered(page);
        const seen = await page.evaluate(async () => {
          const k: K = Reflect.get(window, "__k");
          const d = document.getElementById("m.dlg");
          const close = document.getElementById("m.dlg.close");
          const main = document.getElementById("m.home");
          if (!(d instanceof HTMLDialogElement) || !(close instanceof HTMLButtonElement) || main === null)
            throw new Error("no dialog");
          const before = k.closes.length;
          const t0 = performance.now();
          close.click();
          await k.flush();
          const commit = {
            closes: k.closes.length - before,
            open: d.open,
            exiting: d.hasAttribute("data-k-exiting"),
            inert: d.inert,
            display: getComputedStyle(d).display,
            focused: document.activeElement?.id ?? "",
            pageInert: main.inert || main.closest("[inert]") !== null,
          };
          const frames = await k.watch(d, t0);
          return {
            commit,
            frames,
            after: { exiting: d.hasAttribute("data-k-exiting"), inert: d.inert, display: getComputedStyle(d).display },
          };
        });
        expect(seen.commit).toEqual({
          closes: 1,
          open: false,
          exiting: true,
          inert: true,
          display: "block",
          focused: "m.open",
          pageInert: false,
        });
        for (const f of seen.frames.filter((x) => x.exiting))
          expect(f).toMatchObject({ connected: true, inert: true, display: "block" });
        const end = seen.frames.at(-1)?.t ?? 0;
        expect(end).toBeGreaterThanOrEqual(1000 - 16 - 34);
        expect(end).toBeLessThanOrEqual(1000 + 16 + 600);
        expect(seen.after).toEqual({ exiting: false, inert: false, display: "none" });
      });
    },
    fixedTime(60_000),
  );
});
