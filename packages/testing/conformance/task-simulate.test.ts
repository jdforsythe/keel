// @vitest-environment happy-dom
// Spec: k.reactive, clause "Under `simulate` with `budget: 300`, a scenario rendering a component whose task loops `await ctx.clock.after(10, signal)` forever and then awaiting `run()` rejects with E1704 whose first line holds `E1728 the budget ran out with work in flight: task`; awaiting `run(100)` instead resolves with the loop at its tenth turn."
// k.reactive, Tasks "Under `simulate` a task's work is work in flight (k.drive), named `task` in E1728; a test's end disposes its renders (k.test-run), which aborts their tasks."
// Seed: 1337 (fc.assert below); replays use a SimRun of seed 1 and an empty schedule. @keel/reactive cannot import @keel/testing, so this clause lives here.
// Timing: the budget is `budget: 300` as the clause says and the E1728 case waits at most 600 ms of real time.
import type { Ctx } from "@keel/ctx";
import { task } from "@keel/reactive";
import { clone, template } from "@keel/runtime-dom/ops";
import { s } from "@keel/schema";
import { render, simulate } from "@keel/testing";
import fc from "fast-check";
import { expect, test } from "vitest";
import { SEED, codeOf, messageOf, thrown } from "./fixtures.ts";

const BUDGET = 300;
const replay = { seed: 1, schedule: { net: [], storage: [], offline: [], plans: {} } };
const firstLine = (e: unknown): string => messageOf(e).split("\n")[0] ?? "";

const turns = { n: 0 };
const Looping = Object.assign(
  (_props: Record<string, never>, ctx: Ctx): Node => {
    task(ctx, async (signal) => {
      for (;;) {
        await ctx.clock.after(10, signal);
        turns.n++;
      }
    });
    return clone(template('<p id="loop"></p>'));
  },
  { Props: s.object({}) },
);

test("Under `simulate` with `budget: 300`, a scenario rendering a component whose task loops `await ctx.clock.after(10, signal)` forever and then awaiting `run()` rejects with E1704 whose first line holds `E1728 the budget ran out with work in flight: task`", async () => {
  turns.n = 0;
  const e = await thrown(() =>
    simulate(
      async ({ ctx, run }) => {
        const t = render(Looping, { props: {}, ctx });
        try {
          await run();
        } finally {
          t.dispose();
        }
      },
      { replay, budget: BUDGET },
    ),
  );
  expect(codeOf(e)).toBe("E1704");
  expect(firstLine(e)).toContain("E1728 the budget ran out with work in flight: task");
});

test("awaiting `run(100)` instead resolves with the loop at its tenth turn", async () => {
  turns.n = 0;
  await simulate(
    async ({ ctx, run }) => {
      const t = render(Looping, { props: {}, ctx });
      try {
        await run(100);
        expect(turns.n).toBe(10);
      } finally {
        t.dispose();
      }
    },
    { replay, budget: BUDGET },
  );
});

test("`run(ms)` leaves the looping task at turn `floor(ms / 10)`, for generated `ms`", async () => {
  await fc.assert(
    fc.asyncProperty(fc.integer({ min: 0, max: 400 }), async (ms) => {
      turns.n = 0;
      await simulate(
        async ({ ctx, run }) => {
          const t = render(Looping, { props: {}, ctx });
          try {
            await run(ms);
            expect(turns.n).toBe(Math.floor(ms / 10));
          } finally {
            t.dispose();
          }
        },
        { replay, budget: BUDGET },
      );
    }),
    { seed: SEED, numRuns: 8 },
  );
});

test("a test's end disposes its renders, which aborts their tasks: a task left running by a disposed render stays at its turn", async () => {
  turns.n = 0;
  await simulate(
    async ({ ctx, run }) => {
      const t = render(Looping, { props: {}, ctx });
      await run(30);
      t.dispose();
      const at = turns.n;
      await run(100);
      expect(turns.n).toBe(at);
    },
    { replay, budget: BUDGET },
  );
});
