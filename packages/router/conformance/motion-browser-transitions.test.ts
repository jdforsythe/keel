// @vitest-environment node
// Spec: k.head, clause "In Chromium, with `view.page` and `view.share`, a push from a page whose `Image share=\"recipe.7\"` is in the viewport to one holding `Image share=\"recipe.7\"` calls `startViewTransition` once, the two images share one `view-transition-name` during it and neither has a `style` attribute; with `pageTransition: false`, or under emulated reduced motion, it is not called."
// k.head, Page transitions: "(`back`'s under `:root:active-view-transition-type(back)`, on a move to an earlier entry, typed `back`; where `ViewTransition.prototype` has no `types` the router passes `startViewTransition` the update alone, so no type is active and `page`'s own play)"
// Seed: 1337 (no property: two routes, three moves). Method: ui/conformance/motion-browser-app.ts (the fixture built once by `keel build`, each case its own host and Chromium).
// The fixture's tokens hold `view.page` (with `out`, `in` and `back`) and `view.share`; `/` holds `Image id="m.hero" share="hero"` and the link `m.to.b`,
// `/b` holds `Image id="m.b.hero" share="hero"`. The clause's `recipe.7` is the fixture's `hero`: the value's form is the only thing it names.
// A call is read through the probe's wrapper of `Document.prototype.startViewTransition`: its argument's form (the update alone, or an object
// and its `types`), and each shared element's computed `view-transition-name` and `style` attribute when the update starts (the old page) and
// once it has resolved (the new page). "Carry the type for back and none otherwise": a push and a forward move pass no `back` type.
// The callback form: an init script deletes `ViewTransition.prototype.types` before any script of the app runs, as on a platform without types.
// The `pageTransition: false` half is a click on the fixture's `m.to.b.cut`, a `Link` to `/b` with `pageTransition={false}` (k.router Links).
import { fixedTime } from "@keel/tooling/test-time";
import type { Page } from "playwright-core";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { BOUND, type Probe, type Run, buildMotion, probe, withPage } from "../../ui/conformance/motion-browser-app.ts";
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

/** Waits until `id` is in the document and the probe holds `calls` calls, the last one's update resolved. */
const landed = async (page: Page, id: string, calls: number): Promise<Probe> => {
  await page.waitForFunction(
    ([want, n]) => {
      const k: { calls: { end: number }[] } = Reflect.get(window, "__k");
      const last = k.calls.at(-1);
      return (
        document.getElementById(String(want)) !== null && k.calls.length === n && (n === 0 || (last?.end ?? -1) >= 0)
      );
    },
    [id, calls] as const,
    { timeout: BOUND },
  );
  return probe(page);
};

const click = (page: Page, id: string): Promise<void> =>
  page.evaluate((target) => {
    const el = document.getElementById(target);
    if (!(el instanceof HTMLElement)) throw new Error(`no ${target}`);
    el.click();
  }, id);

const UNTYPED = "delete ViewTransition.prototype.types";

describe("k.head Page transitions in Chromium", () => {
  it(
    "a push from a page whose shared `Image` is in the viewport to one holding the same `share` calls `startViewTransition` once, the two images share one `view-transition-name` during it and neither has a `style` attribute",
    async () => {
      await withPage(dirOf(), "/", {}, async (page) => {
        await click(page, "m.to.b");
        const got = await landed(page, "m.b", 1);
        const call = got.calls[0];
        const old = call?.before.find((s) => s.id === "m.hero");
        const next = call?.after.find((s) => s.id === "m.b.hero");
        expect(old?.name).toBeDefined();
        expect(old?.name).not.toBe("none");
        expect(next?.name).toBe(old?.name);
        expect(old?.style).toBe(false);
        expect(next?.style).toBe(false);
      });
    },
    fixedTime(60_000),
  );

  it(
    "a move back to an earlier entry is typed `back`, and a push and a forward move carry no `back` type",
    async () => {
      await withPage(dirOf(), "/", {}, async (page) => {
        await click(page, "m.to.b");
        await landed(page, "m.b", 1);
        await page.evaluate(() => history.back());
        await landed(page, "m.home", 2);
        await page.evaluate(() => history.forward());
        const got = await landed(page, "m.b", 3);
        expect(got.calls.map((c) => c.types.includes("back"))).toEqual([false, true, false]);
      });
    },
    fixedTime(60_000),
  );

  it(
    "where `ViewTransition.prototype` has no `types` the router passes `startViewTransition` the update alone, on a push and on a move back",
    async () => {
      await withPage(dirOf(), "/", { init: UNTYPED }, async (page) => {
        expect(await page.evaluate(() => "types" in ViewTransition.prototype)).toBe(false);
        await click(page, "m.to.b");
        await landed(page, "m.b", 1);
        await page.evaluate(() => history.back());
        const got = await landed(page, "m.home", 2);
        expect(got.calls.map((c) => c.form)).toEqual(["fn", "fn"]);
      });
    },
    fixedTime(60_000),
  );

  it(
    "with `pageTransition: false` `startViewTransition` is not called, and the push commits",
    async () => {
      await withPage(dirOf(), "/", {}, async (page) => {
        await click(page, "m.to.b.cut");
        const got = await landed(page, "m.b", 0);
        expect(got.calls).toEqual([]);
      });
    },
    fixedTime(60_000),
  );

  it(
    "under emulated reduced motion `startViewTransition` is not called, and the push commits",
    async () => {
      await withPage(dirOf(), "/", { reducedMotion: "reduce" }, async (page) => {
        await click(page, "m.to.b");
        const got = await landed(page, "m.b", 0);
        expect(got.calls).toEqual([]);
      });
    },
    fixedTime(60_000),
  );
});
