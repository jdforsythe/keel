// @vitest-environment node
// k.runtime Motion, the dialog: the exit plays where the dialog was open. In Chromium, on a page scrolled 2,000 px, the
// dialog's box in the commit that closes it (focus going back may scroll the page), and on every frame of its exit, equals
// its box while open; it is `position:fixed` with the highest `z-index`. Seed: 1337 (no property: one dialog, one exit). Method: the motion browser fixture
// (runtime-dom/conformance/motion-browser-app.ts), built once by `keel build`; the case has its own host and Chromium.
import { fixedTime } from "@keel/tooling/test-time";
import { afterAll, beforeAll, expect, it } from "vitest";
import { BOUND, type K, type Run, buildMotion, withPage } from "../../runtime-dom/conformance/motion-browser-app.ts";
import { cleanup, reasons } from "../../testing/conformance/e2e-support.ts";

let built: { dir: string; run: Run } | undefined;
beforeAll(() => {
  built = buildMotion();
}, fixedTime(600_000));
afterAll(cleanup);

it(
  "an exiting dialog keeps the box it had open, on a scrolled page, through its exit",
  async () => {
    expect(built?.run.status, reasons(built?.run)).toBe(0);
    await withPage(built?.dir ?? "", "/", {}, async (page) => {
      await page.evaluate(() => {
        document.documentElement.style.minHeight = "6000px";
        window.scrollTo(0, 2000);
        const open = document.getElementById("m.open");
        if (!(open instanceof HTMLButtonElement)) throw new Error("no m.open");
        open.click();
      });
      await page.waitForFunction(
        () => {
          const d = document.getElementById("m.dlg");
          return d instanceof HTMLDialogElement && d.open && !d.hasAttribute("data-k-entering");
        },
        undefined,
        { timeout: BOUND },
      );
      const seen = await page.evaluate(async () => {
        const k: K = Reflect.get(window, "__k");
        const d = document.getElementById("m.dlg");
        const close = document.getElementById("m.dlg.close");
        if (!(d instanceof HTMLDialogElement) || !(close instanceof HTMLButtonElement)) throw new Error("no dialog");
        const box = (): string => {
          const r = d.getBoundingClientRect();
          return [r.x, r.y, r.width, r.height].map((n) => Math.round(n)).join(",");
        };
        const open = box();
        const scrolled = window.scrollY;
        close.click();
        await k.flush();
        const style = getComputedStyle(d);
        const commit = { open: d.open, exiting: d.hasAttribute("data-k-exiting"), box: box() };
        const placed = { position: style.position, z: style.zIndex };
        const frames: string[] = [];
        for (let i = 0; i < 600 && d.hasAttribute("data-k-exiting"); i++) {
          frames.push(box());
          await new Promise((r) => requestAnimationFrame(r));
        }
        return { open, commit, placed, frames, scrolled };
      });
      expect(seen.scrolled).toBe(2000);
      expect(seen.commit).toEqual({ open: false, exiting: true, box: seen.open });
      expect(seen.placed).toEqual({ position: "fixed", z: "2147483647" });
      expect(seen.frames.length).toBeGreaterThan(0);
      for (const f of seen.frames) expect(f).toBe(seen.open);
    });
  },
  fixedTime(60_000),
);
