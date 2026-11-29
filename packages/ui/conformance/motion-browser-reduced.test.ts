// @vitest-environment node
// k.motion, Choice: "`reduced()`, true when `motion()` is `reduce` or the platform prefers reduced motion (`prefers-reduced-motion: reduce`, followed as it changes)."
// k.motion, CSS: "Reduced motion is `@media (prefers-reduced-motion: reduce)` and `:root[data-k-motion=\"reduce\"]` (Choice)"; k.runtime Exit: "one with no animation running (reduced motion with no reduced form, ...) is removed in that commit"; k.head Page transitions: "It is a cut ... under reduced motion".
// Seed: 1337 (no property: the preference's three states in one session). Method: runtime-dom/conformance/motion-browser-app.ts (the fixture built once by `keel build`, each case its own host and Chromium).
// The fixture's exits use `fade` (no `reduced`) at `slow`, a single value (0ms under reduced motion), so under reduced motion no exit animation runs.
// "No transition runs" is read as no `startViewTransition` call (the probe's wrapper); "the exit closes in the commit" as: after the click and 50
// microtasks (no frame), the note is out of the document and the dialog is closed, not displayed and without `data-k-exiting`. "Takes effect":
// after `emulateMedia` changes `prefers-reduced-motion` on the open page, the next removal and the next push follow the new value, both ways.
import { fixedTime } from "@keel/tooling/test-time";
import type { Page } from "playwright-core";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  BOUND,
  type K,
  type Run,
  buildMotion,
  probe,
  withPage,
} from "../../runtime-dom/conformance/motion-browser-app.ts";
import { cleanup, reasons } from "../../testing/conformance/e2e-support.ts";

let built: { dir: string; run: Run } | undefined;
beforeAll(() => {
  built = buildMotion();
}, fixedTime(600_000));
afterAll(cleanup);

const dirOf = (): string => {
  expect(built?.run.status, reasons(built?.run)).toBe(0);
  return built?.dir ?? "";
};

/** Clicks `m.toggle` with the note shown; what the note is once the commit's microtasks have run. */
const removeNote = (page: Page): Promise<{ connected: boolean; exiting: boolean }> =>
  page.evaluate(async () => {
    const k: K = Reflect.get(window, "__k");
    const note = document.getElementById("m.note");
    const toggle = document.getElementById("m.toggle");
    if (note === null || !(toggle instanceof HTMLButtonElement)) throw new Error("no note");
    toggle.click();
    await k.flush();
    return { connected: note.isConnected, exiting: note.hasAttribute("data-k-exiting") };
  });

/** Clicks `m.toggle` with the note removed and waits for the new note. */
const insertNote = async (page: Page): Promise<void> => {
  await page.evaluate(() => {
    const toggle = document.getElementById("m.toggle");
    if (!(toggle instanceof HTMLButtonElement)) throw new Error("no toggle");
    toggle.click();
  });
  await page.waitForFunction(() => document.getElementById("m.note") !== null, undefined, { timeout: BOUND });
};

const push = async (page: Page, id: string, to: string): Promise<number> => {
  await page.evaluate((target) => {
    const el = document.getElementById(target);
    if (!(el instanceof HTMLElement)) throw new Error(`no ${target}`);
    el.click();
  }, id);
  await page.waitForFunction((want) => document.getElementById(want) !== null, to, { timeout: BOUND });
  await page.waitForFunction(
    () => {
      const k: { calls: { end: number }[] } = Reflect.get(window, "__k");
      return k.calls.every((c) => c.end >= 0);
    },
    undefined,
    { timeout: BOUND },
  );
  return (await probe(page)).calls.length;
};

const closeDialogNow = (page: Page) =>
  page.evaluate(async () => {
    const k: K = Reflect.get(window, "__k");
    const open = document.getElementById("m.open");
    const d = document.getElementById("m.dlg");
    if (!(open instanceof HTMLButtonElement) || !(d instanceof HTMLDialogElement)) throw new Error("no dialog");
    open.click();
    for (let i = 0; i < 600 && !d.open; i++) await new Promise((r) => requestAnimationFrame(r));
    const close = document.getElementById("m.dlg.close");
    if (!(close instanceof HTMLButtonElement)) throw new Error("no close");
    close.click();
    await k.flush();
    return { open: d.open, exiting: d.hasAttribute("data-k-exiting"), display: getComputedStyle(d).display };
  });

describe("k.motion Choice in Chromium: reduced motion", () => {
  it(
    "under `prefers-reduced-motion: reduce` no page transition runs, an exit removes in the commit and a dialog's exit closes it in the commit",
    async () => {
      await withPage(dirOf(), "/", { reducedMotion: "reduce" }, async (page) => {
        expect((await removeNote(page)).connected).toBe(false);
        expect(await closeDialogNow(page)).toEqual({ open: false, exiting: false, display: "none" });
        expect(await push(page, "m.to.b", "m.b")).toBe(0);
      });
    },
    fixedTime(60_000),
  );

  it(
    'with `<html data-k-motion="reduce">` (the `keel-motion=reduce` cookie) and no platform preference, an exit removes in the commit and no page transition runs',
    async () => {
      await withPage(dirOf(), "/", { cookie: { name: "keel-motion", value: "reduce" } }, async (page) => {
        expect(await page.evaluate(() => document.documentElement.getAttribute("data-k-motion"))).toBe("reduce");
        expect((await removeNote(page)).connected).toBe(false);
        expect(await push(page, "m.to.b", "m.b")).toBe(0);
      });
    },
    fixedTime(60_000),
  );

  it(
    "a change of `prefers-reduced-motion` mid-session takes effect on the next exit and the next push, both ways",
    async () => {
      await withPage(dirOf(), "/", {}, async (page) => {
        expect(await removeNote(page)).toEqual({ connected: true, exiting: true });
        await insertNote(page);
        await page.emulateMedia({ reducedMotion: "reduce" });
        expect((await removeNote(page)).connected).toBe(false);
        await insertNote(page);
        expect(await push(page, "m.to.b", "m.b")).toBe(0);
        await page.emulateMedia({ reducedMotion: "no-preference" });
        expect(await push(page, "m.to.home", "m.home")).toBe(1);
        expect(await removeNote(page)).toEqual({ connected: true, exiting: true });
      });
    },
    fixedTime(60_000),
  );
});
