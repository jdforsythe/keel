// Spec: k.ctx, clause "On a bare `createCtx({})` ctx and on a sim ctx, with no observer taking errors, a task's rejection with `Error('x')` writes one line `keel.unexpected Error: x` to `console.error`; with an `['error']` observer, none."
// Seed 1337. The bare and sim ctx cases of "a task's rejection with `Error('x')` ... writes one line `keel.unexpected Error: x` to `console.error`"; the same invariant over generated observers on a ctx given to no `mount` is asserted with `report` in packages/ctx/conformance/observe-takes-errors.test.ts.
// ASSUMPTION (spec silent): `console.error` is replaced by a recorder, and "one line" is one call whose only argument is the line.
// Time: no real timers; a macrotask turn is `setImmediate` of node:timers.
import { setImmediate } from "node:timers";
import { createCtx, observe } from "@keel/ctx";
import type { CtxEvent } from "@keel/ctx";
import { scope, task } from "@keel/reactive";
import fc from "fast-check";
import { afterEach, beforeEach, describe, expect, test } from "vitest";

const SEED = 1337;
const hops = async (n = 12): Promise<void> => {
  for (let i = 0; i < n; i++) await Promise.resolve();
};
const turn = (): Promise<void> => new Promise<void>((r) => setImmediate(r));
const lines: unknown[][] = [];
const realConsoleError = console.error;
beforeEach(() => {
  lines.length = 0;
  console.error = (...args: unknown[]): void => {
    lines.push(args);
  };
});
afterEach(() => {
  console.error = realConsoleError;
});

const makers = [
  ["a bare `createCtx({})` ctx", () => createCtx({})],
  ["a sim ctx", () => createCtx({ mode: "sim", seed: SEED })],
] as const;

describe("k.ctx Reports: a task's rejection on a bare or sim ctx", () => {
  for (const [name, make] of makers) {
    test(`on ${name}, with no observer taking errors, a task's rejection with \`Error('x')\` writes one line \`keel.unexpected Error: x\` to \`console.error\`; with an \`['error']\` observer, none`, async () => {
      const reject = async (ctx: ReturnType<typeof createCtx>): Promise<void> => {
        scope(
          () => {
            task(ctx, async () => {
              throw new Error("x");
            });
          },
          { detached: true },
        );
        await hops();
        await turn();
      };
      await reject(make());
      expect(lines).toEqual([["keel.unexpected Error: x"]]);
      lines.length = 0;
      const ctx = make();
      const events: CtxEvent[] = [];
      observe(ctx, ["error"], (e) => events.push(e));
      await reject(ctx);
      expect(lines).toEqual([]);
      expect(events.filter((e) => e.kind === "error")).toHaveLength(1);
    });
  }

  test("for any generated message, the line is `keel.unexpected Error: <message>`, once", async () => {
    await fc.assert(
      fc.asyncProperty(fc.stringMatching(/^[a-z]{1,10}$/), async (msg) => {
        lines.length = 0;
        const ctx = createCtx({ mode: "sim", seed: SEED });
        scope(
          () => {
            task(ctx, async () => {
              throw new Error(msg);
            });
          },
          { detached: true },
        );
        await hops();
        await turn();
        expect(lines).toEqual([[`keel.unexpected Error: ${msg}`]]);
      }),
      { seed: SEED, numRuns: 15 },
    );
  });
});
