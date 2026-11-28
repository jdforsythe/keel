// k.task Failures: a task whose work resolves to a failed `Result` is reported as a rejection, its code as the
// message; after the abort an `AbortError` (or one a `cause` chain reaches) is the cancellation, before it a failure.
// Seed 1337.
import { type CtxEvent, createCtx, observe } from "@keel/ctx";
import { err, ok, s } from "@keel/schema";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { scope, task } from "../src/index.ts";

const SEED = 1337;
const settle = async (): Promise<void> => {
  for (let i = 0; i < 6; i++) await Promise.resolve();
};
const errorsOf = (ctx: ReturnType<typeof createCtx>): string[] => {
  const got: string[] = [];
  observe(ctx, ["error"], (e: CtxEvent) => {
    if (e.kind === "error") got.push(e.error.message);
  });
  return got;
};
const abortError = (): Error => Object.assign(new Error("stopped"), { name: "AbortError" });

describe("k.task Failures", () => {
  it("a failed Result is one report with its code as the message; ok or a plain value is none", async () => {
    await fc.assert(
      fc.asyncProperty(fc.stringMatching(/^m\.[a-z]{1,8}$/), fc.boolean(), async (code, fails) => {
        const ctx = createCtx({ mode: "sim", seed: SEED });
        const got = errorsOf(ctx);
        const E = s.error(code, s.object({}));
        scope(() => task(ctx, async () => (fails ? err(E.make({})) : ok(1))), { detached: true });
        await settle();
        expect(got).toEqual(fails ? [code] : []);
      }),
      { seed: SEED, numRuns: 20 },
    );
  });

  it("an AbortError, bare or through causes, is the cancellation after the abort and a failure before it", async () => {
    await fc.assert(
      fc.asyncProperty(fc.nat({ max: 3 }), fc.boolean(), async (depth, afterAbort) => {
        const ctx = createCtx({ mode: "sim", seed: SEED });
        const got = errorsOf(ctx);
        let reason: unknown = abortError();
        for (let i = 0; i < depth; i++) reason = new Error("wrapped", { cause: reason });
        const held: { open?: () => void } = {};
        const gate = new Promise<void>((open) => {
          held.open = open;
        });
        const sc = scope(
          () =>
            task(ctx, async () => {
              await gate;
              throw reason;
            }),
          { detached: true },
        );
        await settle();
        if (afterAbort) sc.dispose();
        held.open?.();
        await settle();
        expect(got).toHaveLength(afterAbort ? 0 : 1);
        if (!afterAbort) sc.dispose();
      }),
      { seed: SEED, numRuns: 16 },
    );
  });
});
