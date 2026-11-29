// @vitest-environment node
// Spec: k.head, clause "In Chromium, with `view.page`, a click on `<Link to={href} pageTransition={false}>` to another route calls `startViewTransition` zero times, and on one with no `pageTransition` once; a `Link` with `pageTransition={false}` renders `data-k-page-transition=\"false\"`."
// k.router, Links: "`Link` takes `to` and `pageTransition`, written as `data-k-page-transition`, which its click's navigation carries as `navigate`'s option (k.head Page transitions)."
// Seed: 1337 (no property: two links). Method: ui/conformance/motion-browser-app.ts (the fixture built once by `keel build`, each case its own host and Chromium).
// The fixture's tokens hold `view.page`; on `/`, `m.to.b.cut` is `<Link to={m.href('m.b')} pageTransition={false}>` and `m.to.b` the same
// `Link` with no `pageTransition`. Calls are counted by the probe's wrapper of `Document.prototype.startViewTransition`, read once `/b`'s
// `m.b` is in the document; the attribute is read on the element the `Link` renders with its id.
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

describe("k.head Page transitions in Chromium: `Link`'s `pageTransition`", () => {
  it(
    "a click on `<Link to={href} pageTransition={false}>` to another route calls `startViewTransition` zero times",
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
    "a click on a `Link` with no `pageTransition` calls it once",
    async () => {
      await withPage(dirOf(), "/", {}, async (page) => {
        await click(page, "m.to.b");
        const got = await landed(page, "m.b", 1);
        expect(got.calls).toHaveLength(1);
      });
    },
    fixedTime(60_000),
  );

  it(
    'a `Link` with `pageTransition={false}` renders `data-k-page-transition="false"`',
    async () => {
      await withPage(dirOf(), "/", {}, async (page) => {
        const got = await page.evaluate(() =>
          document.getElementById("m.to.b.cut")?.getAttribute("data-k-page-transition"),
        );
        expect(got).toBe("false");
      });
    },
    fixedTime(60_000),
  );
});
