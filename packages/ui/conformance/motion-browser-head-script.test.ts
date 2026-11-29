// @vitest-environment node
// k.motion, Choice: "the head script (k.schemes First paint) sets it from the cookie, shipping also where a `set` call's argument is not an object literal leaving `motion` out, or the tokens hold `keyframes`, `view` or a motion pair."
// k.schemes, First paint: "a classic script of at most 300 bytes that sets the attributes from the cookies before the body is parsed"
// Seed: 1337 (no property: the cookie's two states). Method: runtime-dom/conformance/motion-browser-app.ts (the fixture built once by `keel build`, each case its own host and Chromium).
// The fixture is a `client` deployable whose tokens hold `keyframes` and `view`, so its `index.html` ships the head script.
// "Before the body is parsed" is read through the probe: a mutation observer made before any document script runs reads `<html>`'s
// `data-k-motion` in the first callback that sees `<body>` inserted; no deferred or module script (the app's entry) has run by then,
// so only a head script can have set it; the case also reads that no `main` was rendered by then.
import { fixedTime } from "@keel/tooling/test-time";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { type Run, buildMotion, probe, withPage } from "../../runtime-dom/conformance/motion-browser-app.ts";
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

describe("k.motion Choice in Chromium: the head script", () => {
  it(
    'with the cookie `keel-motion=reduce`, `<html>` has `data-k-motion="reduce"` when the parser inserts `<body>`',
    async () => {
      await withPage(dirOf(), "/", { cookie: { name: "keel-motion", value: "reduce" } }, async (page) => {
        const got = await probe(page);
        expect(got.bodyMain).toBe(false);
        expect(got.bodyMotion).toBe("reduce");
      });
    },
    fixedTime(60_000),
  );

  it(
    "with no `keel-motion` cookie, `<html>` has no `data-k-motion` when the parser inserts `<body>`, nor after the app has mounted",
    async () => {
      await withPage(dirOf(), "/", {}, async (page) => {
        expect((await probe(page)).bodyMotion).toBeNull();
        expect(await page.evaluate(() => document.documentElement.hasAttribute("data-k-motion"))).toBe(false);
      });
    },
    fixedTime(60_000),
  );
});
