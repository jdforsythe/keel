// @vitest-environment happy-dom
// Spec: k.task, clause "A test rendering, under a sim ctx, a component whose task awaits `ctx.clock.after(1000, signal)` and then a sim net route sees the task's write after `ctx.clock.advance(1000)` and `await settle()` (k.testing), in under 100 ms of real time."
// Seed 1337 (the property below). The 100 ms of real time is the vitest bound on each test (`testTime(100)`, scaled by KEEL_TEST_TIME_SCALE), not a clock read: this file reads no real clock.
// ASSUMPTION (spec silent): `ctx.net.fetch` takes a request, so the task's fetch is `new Request(url, { signal })`; the sim net's delay is 0 (no schedule), so only the clock's `after` is waited on.
import type { Ctx } from "@keel/ctx";
import { signal as makeSignal, task } from "@keel/reactive";
import { clone, template, text } from "@keel/runtime-dom/ops";
import { s } from "@keel/schema";
import { render } from "@keel/testing";
import { testTime } from "@keel/tooling/test-time";
import fc from "fast-check";
import { expect, test } from "vitest";
import { SEED, simCtx } from "./fixtures.ts";

const Late = (after: number) =>
  Object.assign(
    (_props: Record<string, never>, ctx: Ctx): Node => {
      const root = clone(template('<p id="out"></p>'));
      const out = makeSignal("waiting");
      text(root, () => out.get());
      task(ctx, async (signal) => {
        await ctx.clock.after(after, signal);
        const res = await ctx.net.fetch(new Request("https://sim.example.test/late", { signal }));
        out.set(await res.text());
      });
      return root;
    },
    { Props: s.object({}) },
  );

const ctxWithRoute = () => {
  const ctx = simCtx();
  ctx.net.route("https://sim.example.test/*", () => new Response("done"));
  return ctx;
};

test(
  "A test rendering, under a sim ctx, a component whose task awaits `ctx.clock.after(1000, signal)` and then a sim net route sees the task's write after `ctx.clock.advance(1000)` and `await settle()`, in under 100 ms of real time",
  async () => {
    const ctx = ctxWithRoute();
    const t = render(Late(1000), { props: {}, ctx });
    try {
      await t.settle();
      expect(t.find("out").text).toBe("waiting");
      ctx.clock.advance(1000);
      await t.settle();
      expect(t.find("out").text).toBe("done");
    } finally {
      t.dispose();
    }
  },
  testTime(100),
);

test(
  "for any generated delay, the write is not seen before the clock passes it and is seen after, with no sleep",
  async () => {
    await fc.assert(
      fc.asyncProperty(fc.integer({ min: 1, max: 60000 }), async (delay) => {
        const ctx = ctxWithRoute();
        const t = render(Late(delay), { props: {}, ctx });
        try {
          await t.settle();
          ctx.clock.advance(delay - 1);
          await t.settle();
          expect(t.find("out").text).toBe("waiting");
          ctx.clock.advance(1);
          await t.settle();
          expect(t.find("out").text).toBe("done");
        } finally {
          t.dispose();
        }
      }),
      { seed: SEED, numRuns: 10 },
    );
  },
  testTime(1000),
);
