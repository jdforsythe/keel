// @vitest-environment node
// Spec: k.head, clause "In Chromium, with `view.page`, `navigate(href, { pageTransition: false })` to a page whose guard denies and redirects to another route calls `startViewTransition` zero times, and with no `pageTransition` once."
// k.head, Page transitions: "`pageTransition: false` cuts any; a guard's redirect (k.guards) carries its navigation's `pageTransition`."
// Seed: 1337 (no property: one navigation, with and without the option). Method: ui/conformance/motion-browser-app.ts (the fixture built once by `keel build`, each case its own host and Chromium).
// The fixture's tokens hold `view.page`; `/c` is under the guard `deny`, which always denies and redirects to `/b`. On `/`, `m.go.c` calls
// `navigate(m.href('m.c'), { pageTransition: false })` and `m.go.c.plain` `navigate(m.href('m.c'))`. Calls are counted by the probe's wrapper
// of `Document.prototype.startViewTransition`, read once `/b`'s `m.b` is in the document.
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

describe("k.head Page transitions in Chromium: `navigate`'s `pageTransition` through a guard's redirect", () => {
  it(
    "`navigate(href, { pageTransition: false })` to a page whose guard denies and redirects to another route calls `startViewTransition` zero times",
    async () => {
      await withPage(dirOf(), "/", {}, async (page) => {
        await click(page, "m.go.c");
        const got = await landed(page, "m.b", 0);
        expect(got.calls).toEqual([]);
      });
    },
    fixedTime(60_000),
  );

  it(
    "with no `pageTransition` it calls `startViewTransition` once",
    async () => {
      await withPage(dirOf(), "/", {}, async (page) => {
        await click(page, "m.go.c.plain");
        const got = await landed(page, "m.b", 1);
        expect(got.calls).toHaveLength(1);
      });
    },
    fixedTime(60_000),
  );
});
