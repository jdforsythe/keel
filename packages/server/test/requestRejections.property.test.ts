// @vitest-environment happy-dom
// k.deploy Process, k.server Log: wherever in a request's life a failure lands (its loader, action, guard, API route,
// live stream or component's render; before any await, after some microtasks, or after a timer), an awaited one fails only that
// request and reaches no process listener, and a floating one is exactly one E1577 `unhandledRejection` record naming
// the route it ran in, with no thrown text, counted with no drain; either way the request
// after it answers 200, no response body holds the failure's text, and no record holds the `.pii()` value an action was posted. Seed 1337.
import fc from "fast-check";
import { afterAll, afterEach, beforeEach, describe, expect, it } from "vitest";
import { CONTACT, SEED, SITES, type When, failingApp, processSide, requestTo, settled } from "./requestRejections.ts";

const side = processSide();
beforeEach(() => {
  side.clear();
  side.swap();
});
afterEach(() => side.restore());
afterAll(() => side.restore());

const whens: fc.Arbitrary<When> = fc.oneof(
  fc.constant<When>({ kind: "sync" }),
  fc.integer({ min: 0, max: 12 }).map((n): When => ({ kind: "ticks", n })),
  fc.integer({ min: 0, max: 20 }).map((ms): When => ({ kind: "timer", ms })),
);
const FLOATING = { "floating-page": "app.f", "floating-api": "api.f" } as const;
const targets = fc.constantFrom(...SITES, "floating-page" as const, "floating-api" as const);

describe("a failure at an arbitrary point of a request's life", () => {
  it("fails that request or is one E1577 record, and the next request answers 200", async () => {
    await fc.assert(
      fc.asyncProperty(targets, whens, fc.boolean(), async (target, when, nextIsApi) => {
        side.clear();
        const { app, lines } = await failingApp(when);
        const res = await app.fetch(requestTo(target));
        const body = await res.text();
        await settled();
        const next = await app.fetch(requestTo(nextIsApi ? "api-ok" : "page-ok"));
        await next.text();
        await app.close();
        expect(next.status).toBe(200);
        if (target === "action") expect(lines.join("\n")).not.toContain(CONTACT);
        expect(side.records.join("\n")).not.toContain("refused");
        expect(body).not.toContain(CONTACT);
        if (target === "floating-page" || target === "floating-api") {
          expect(res.status).toBe(200);
          expect(side.seen).toEqual(["unhandledRejection"]);
          expect(side.records.map((l): unknown => JSON.parse(l))).toEqual([
            {
              kind: "diag",
              code: "E1577",
              message: expect.stringMatching(
                new RegExp(
                  `^uncaught rejection in work of route ${FLOATING[target].replace(".", "\\.")}: Error #[0-9a-f]{8}`,
                ),
              ),
              see: "k.deploy",
              frames: [],
            },
          ]);
          expect(side.stops()).toBe(0);
          expect(side.rejections()).toBe(1);
        } else {
          expect(res.status).toBe(target === "live" ? 200 : 500);
          expect(side.seen).toEqual([]);
          expect(side.records).toEqual([]);
          expect(side.stops()).toBe(0);
        }
      }),
      { seed: SEED, numRuns: 60 },
    );
  });
});
