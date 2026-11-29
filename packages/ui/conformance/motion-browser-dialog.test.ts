// @vitest-environment node
// Spec: k.runtime, clause "In Chromium, a `dialog` `Part` with that `exit` and `open` from a signal, on a page scrolled 2,000 px: setting `open` false closes it and focuses the element focused at open in that commit, and the closed dialog is displayed with `inert`, `data-k-exiting`, `position:fixed` and the bounding box it had open until its exit ends, then has neither and is not displayed."
// k.runtime, Motion: "A `dialog` or `alertdialog` `Part`: with `enter`, `open` true sets `data-k-entering` after `showModal()`; with `exit`, `open` false calls `close()` in the commit, moves focus as k.aria Behavior says, and plays the exit, bounded as above, on the closed dialog, `inert` and without `data-k-entering`, where it was open: a `dialog[data-k-exiting]` rule under every app rule gives it the user agent's `:modal` placement and the top `z-index`, 2147483647; out of the top layer it is topmost only in its stacking context, an ancestor's `transform`, `filter` or `contain` holds it, and its `::backdrop` goes at `close()`."
// Seed: 1337 (no property: one dialog, one exit). Method: motion-browser-app.ts (the fixture built once by `keel build`, each case its own host and Chromium).
// The dialog `m.dlg` has `enter` appear and `exit` fade, each `slow` (1000 ms); `m.open` opens it and `m.dlg.close` sets `open` false.
// "In the commit" is read as: before any task runs after the click (the click and 50 microtasks in one evaluation, no frame).
// "Until its exit ends": every animation frame from the click until `data-k-exiting` goes shows the dialog connected, displayed and
// inert, and it goes no earlier than 1000 ms less one frame (16 ms) and 34 ms for when the class applies, and no later than 1000 ms plus
// one frame plus 600 ms of slack for a loaded shared machine: the clause's bound is delay plus duration plus one frame; the slack is
// stated, not tuned. "Is not displayed" afterwards: computed `display` `none`.
// "A page scrolled 2,000 px": the case appends a 5,000 px tall `div` to `<body>` and scrolls the window to 2,000 before opening, and
// focuses `m.open` with `preventScroll`. "The bounding box it had open": `getBoundingClientRect()` once its enter has ended, against
// every exiting frame's, within 1 px for subpixel layout. "The top `z-index`" is read as 2147483647, the largest a `z-index` computes to;
// "its `::backdrop` goes at `close()`" as the closed dialog no longer matching `:modal` in the commit (a `::backdrop` is drawn only
// for an element in the top layer). The stacking limits ("topmost only in its stacking context", an ancestor's `transform`, `filter`
// or `contain` holding it) state what the platform does not give, and are not asserted. Times are the page's clock (the probe's `now()`), read in the evaluation.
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

const openDialog = async (page: Page, scrolled = false): Promise<void> => {
  await page.evaluate((scroll) => {
    const open = document.getElementById("m.open");
    if (!(open instanceof HTMLButtonElement)) throw new Error("no m.open");
    if (scroll) {
      const tall = document.createElement("div");
      tall.style.height = "5000px";
      document.body.appendChild(tall);
      window.scrollTo(0, 2000);
    }
    open.focus({ preventScroll: true });
    open.click();
  }, scrolled);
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
    "on a page scrolled 2,000 px, setting `open` false calls `close()` once in the commit and focuses the element focused at open, the page not inert, and the closed dialog is displayed with `inert`, `data-k-exiting`, `position:fixed` and the bounding box it had open until its exit ends, then has neither and is not displayed; it has the top `z-index` and no `::backdrop` once closed",
    async () => {
      await withPage(dirOf(), "/", {}, async (page) => {
        await openDialog(page, true);
        await entered(page);
        const seen = await page.evaluate(async () => {
          const k: K = Reflect.get(window, "__k");
          const d = document.getElementById("m.dlg");
          const close = document.getElementById("m.dlg.close");
          const main = document.getElementById("m.home");
          if (!(d instanceof HTMLDialogElement) || !(close instanceof HTMLButtonElement) || main === null)
            throw new Error("no dialog");
          const scrollY = window.scrollY;
          const r = d.getBoundingClientRect();
          const openBox = { x: r.x, y: r.y, width: r.width, height: r.height };
          const before = k.closes.length;
          const t0 = k.now();
          close.click();
          await k.flush();
          const commit = {
            closes: k.closes.length - before,
            open: d.open,
            exiting: d.hasAttribute("data-k-exiting"),
            inert: d.inert,
            display: getComputedStyle(d).display,
            position: getComputedStyle(d).position,
            zIndex: getComputedStyle(d).zIndex,
            modal: d.matches(":modal"),
            focused: document.activeElement?.id ?? "",
            pageInert: main.inert || main.closest("[inert]") !== null,
          };
          const frames = await k.watch(d, t0);
          return {
            scrollY,
            openBox,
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
          position: "fixed",
          zIndex: "2147483647",
          modal: false,
          focused: "m.open",
          pageInert: false,
        });
        expect(seen.scrollY).toBe(2000);
        for (const f of seen.frames.filter((x) => x.exiting)) {
          expect(f).toMatchObject({ connected: true, inert: true, display: "block", position: "fixed" });
          for (const side of ["x", "y", "width", "height"] as const)
            expect(Math.abs(f.rect[side] - seen.openBox[side])).toBeLessThanOrEqual(1);
        }
        const end = seen.frames.at(-1)?.t ?? 0;
        expect(end).toBeGreaterThanOrEqual(1000 - 16 - 34);
        expect(end).toBeLessThanOrEqual(1000 + 16 + 600);
        expect(seen.after).toEqual({ exiting: false, inert: false, display: "none" });
      });
    },
    fixedTime(60_000),
  );
});
