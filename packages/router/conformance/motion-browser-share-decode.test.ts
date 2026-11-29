// @vitest-environment node
// k.head, Page transitions: "when such a new-page element is an `img`, the transition's update resolves once its `decode()` settles or 100 ms have passed, whichever is first, so it starts on a decoded image"
// Seed: 1337 (no property: one shared image, two decode outcomes). Method: runtime-dom/conformance/motion-browser-app.ts (the fixture built once by `keel build`, each case its own host and Chromium).
// A push from `/` (`Image id="m.hero" share="hero"`) to `/b` (`Image id="m.b.hero" share="hero"`). The probe wraps `HTMLImageElement.prototype.decode`
// (recording the element and the page time of each call) and the update `startViewTransition` is given (the page time it resolves).
// `window.__kDecode = 'never'` makes decode never settle: the update resolves no earlier than 100 ms after the call (2 ms below for the page
// clock's coarsening) and no later than 100 ms plus 400 ms of slack for a loaded shared machine. `'now'` makes it settle at once: the update
// resolves under 100 ms after the call, so the wait is the decode's and not a fixed 100 ms.
import { fixedTime } from "@keel/tooling/test-time";
import type { Page } from "playwright-core";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  BOUND,
  type Probe,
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

/** Pushes `/b` through the link and waits for its transition's update to resolve. */
const push = async (page: Page): Promise<Probe> => {
  await page.evaluate(() => {
    const el = document.getElementById("m.to.b");
    if (!(el instanceof HTMLElement)) throw new Error("no m.to.b");
    el.click();
  });
  await page.waitForFunction(
    () => {
      const k: { calls: { end: number }[] } = Reflect.get(window, "__k");
      return document.getElementById("m.b") !== null && (k.calls[0]?.end ?? -1) >= 0;
    },
    undefined,
    { timeout: BOUND },
  );
  return probe(page);
};

/** The time from the new page's shared image's `decode()` call to the update's resolution. */
const waited = (got: Probe): number => {
  const decode = got.decodes.find((d) => d.id === "m.b.hero");
  expect(decode, "decode() called on the new page's shared img").toBeDefined();
  expect(got.calls).toHaveLength(1);
  return (got.calls[0]?.end ?? 0) - (decode?.at ?? 0);
};

describe("k.head Page transitions in Chromium: a shared image's decode", () => {
  it(
    "a new-page shared `img` whose `decode()` never settles holds the transition's update for 100 ms, then it resolves",
    async () => {
      await withPage(dirOf(), "/", { init: "window.__kDecode = 'never'" }, async (page) => {
        const t = waited(await push(page));
        expect(t).toBeGreaterThanOrEqual(100 - 2);
        expect(t).toBeLessThanOrEqual(100 + 400);
      });
    },
    fixedTime(60_000),
  );

  it(
    "a new-page shared `img` whose `decode()` settles at once lets the update resolve before 100 ms have passed",
    async () => {
      await withPage(dirOf(), "/", { init: "window.__kDecode = 'now'" }, async (page) => {
        expect(waited(await push(page))).toBeLessThan(100);
      });
    },
    fixedTime(60_000),
  );
});
