// Spec: k.sim, clause "In a realm where `@keel/ctx/sim` was never evaluated, `createCtx({ mode: 'sim', seed: 1 })` throws E1609 and makes no request; after `import '@keel/ctx/sim'` the same call returns a sim ctx whose clock starts at 0."
// Seed 1337 (the property below). This file never imports `@keel/ctx/sim` statically: the first cases run in the realm of this test file before the entry is evaluated, the last evaluates it with a dynamic `import()`. Cases run in file order; the file runs in its own realm (vitest's file isolation).
// ASSUMPTION (spec silent): "makes no request" is `globalThis.fetch` called zero times; E1609's message is `sim ctx without its entry: import '@keel/ctx/sim'` (k.sim Entry).
// ASSUMPTION (spec silent): "never falls back to a real ctx" is that no ctx is returned: the call throws.
import { createCtx } from "@keel/ctx";
import fc from "fast-check";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

const SEED = 1337;
// A variable specifier keeps the entry out of the static import graph, so the cases before this one run in a realm that never evaluated it.
const SIM_ENTRY = "@keel/ctx/sim";
const MESSAGE = "sim ctx without its entry: import '@keel/ctx/sim'";
const thrown = (f: () => unknown): unknown => {
  try {
    f();
  } catch (e) {
    return e;
  }
  return undefined;
};
const messageOf = (e: unknown): string => (e instanceof Error ? e.message : String(e));

beforeEach(() => {
  vi.stubGlobal("fetch", vi.fn());
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe("k.sim Entry", () => {
  test("In a realm where `@keel/ctx/sim` was never evaluated, `createCtx({ mode: 'sim', seed: 1 })` throws E1609 and makes no request", () => {
    const e = thrown(() => createCtx({ mode: "sim", seed: 1 }));
    expect(e).toBeInstanceOf(Error);
    expect(messageOf(e)).toContain("E1609");
    expect(messageOf(e)).toContain(MESSAGE);
    expect(vi.mocked(globalThis.fetch)).not.toHaveBeenCalled();
  });

  test("for any generated seed, a sim ctx made before the entry is evaluated throws E1609 and never falls back to a real ctx", () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 2 ** 31 - 1 }), (seed) => {
        const e = thrown(() => createCtx({ mode: "sim", seed }));
        expect(messageOf(e)).toContain("E1609");
      }),
      { seed: SEED, numRuns: 20 },
    );
  });

  test("after `import '@keel/ctx/sim'` the same call returns a sim ctx whose clock starts at 0", async () => {
    await import(/* @vite-ignore */ SIM_ENTRY);
    const ctx = createCtx({ mode: "sim", seed: 1 });
    expect(ctx.clock.now()).toBe(0);
    expect("advance" in ctx.clock).toBe(true);
  });
});
