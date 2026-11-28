// No bullet clause (prose only). k.ctx Observers: "its throw stops no other observer and is reported (Reports)"; Reports: "An observer's throw, on any event, is itself reported as an unobserved `keel.unexpected` is below, `String` of the thrown value as its message, and never as an event, so no observer sees its own throw." (the client-ctx cases are asserted in packages/runtime-dom/conformance/ctx-observer-throw.test.ts, where `mount` builds the client ctx)
// Seed 1337 (the property below). Here the ctx is a bare sim ctx, "any other ctx": the report is `console.error` as one line `keel.unexpected <message>`. A `keel.unexpected` error event is made with `report` of `@keel/ctx/internal`, as observe-kept-errors.test.ts does.
// ASSUMPTION (spec silent): `console.error` is replaced by a recorder; "one line" is one call whose only argument is the line.
import "@keel/ctx/sim";
import { type CtxEvent, createCtx, observe } from "@keel/ctx";
import { report } from "@keel/ctx/internal";
import fc from "fast-check";
import { afterEach, beforeEach, describe, expect, test } from "vitest";

const SEED = 1337;
const lines: unknown[][] = [];
const real = console.error;
beforeEach(() => {
  lines.length = 0;
  console.error = (...a: unknown[]): void => {
    lines.push(a);
  };
});
afterEach(() => {
  console.error = real;
});
const nav: CtxEvent = { kind: "nav", href: "/a", route: { id: "a", path: "/a", params: {}, search: {}, schemas: {} } };

describe("k.ctx Observers: an observer's throw is reported and stops no other observer", () => {
  test("a throwing `nav` observer is reported as one line `keel.unexpected Error: n`, later observers still get the event, and none gets an `error` event", () => {
    const ctx = createCtx({ mode: "sim", seed: SEED });
    const seen: CtxEvent[] = [];
    observe(ctx, ["nav"], () => {
      throw new Error("n");
    });
    observe(ctx, "*", (e) => seen.push(e));
    report(ctx, nav);
    expect(seen.map((e) => e.kind)).toEqual(["nav"]);
    expect(lines).toEqual([["keel.unexpected Error: n"]]);
  });

  test("for any generated thrown message the line is `keel.unexpected <String(thrown)>`, and no observer sees its own throw as an event", () => {
    fc.assert(
      fc.property(fc.stringMatching(/^[a-z]{1,10}$/), (m) => {
        lines.length = 0;
        const ctx = createCtx({ mode: "sim", seed: SEED });
        const seen: CtxEvent[] = [];
        observe(ctx, "*", (e) => {
          seen.push(e);
          throw new Error(m);
        });
        report(ctx, nav);
        expect(seen.filter((e) => e.kind === "error")).toEqual([]);
        expect(lines).toEqual([[`keel.unexpected Error: ${m}`]]);
      }),
      { seed: SEED, numRuns: 10 },
    );
  });
});
