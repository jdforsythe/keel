// @vitest-environment happy-dom
// Spec: k.head, clause "In the harness and where `document.startViewTransition` is missing, a navigation with tokens holding `view.page` commits as without them: `route()`, focus and scroll after it are as the Client clauses give."
// Seed: 1337 (the property draws the scroll position and the `pageTransition` option).
// Assumed: the spec names no seam that gives the harness `tokens` holding `view.page`; only the half "where `document.startViewTransition` is missing" is asserted (happy-dom has none), with the commit's `route()`, scroll as the Client clauses give. "Focus after it" is asserted in head-focus.test.ts's cases and not repeated. The tokens half is untestable as written.
import fc from "fast-check";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { SEED, appContract, now, resetObservations, settle, start } from "./fixtures.ts";

describe("k.head Page transitions: no startViewTransition", () => {
  beforeEach(resetObservations);
  afterEach(() => undefined);

  it("`document.startViewTransition` is missing here", () => {
    expect("startViewTransition" in document).toBe(false);
  });

  it("a navigation to another route commits: `route()` is the new route and scroll is 0, whatever `pageTransition` says (property)", async () => {
    const app = await start("/", { render: true });
    await fc.assert(
      fc.asyncProperty(
        fc.integer({ min: 1, max: 4000 }),
        fc.constantFrom(undefined, true, false),
        async (y, transition) => {
          window.scrollTo(0, y);
          await app.router.navigate(
            appContract.href("app.ordersList"),
            transition === undefined ? {} : { pageTransition: transition },
          );
          await settle();
          expect(now(app.router)).toMatchObject({ id: "app.ordersList" });
          expect(window.scrollY).toBe(0);
          await app.router.navigate(appContract.href("app.home"));
          await settle();
        },
      ),
      { seed: SEED, numRuns: 20 },
    );
    app.stop();
  });
});
