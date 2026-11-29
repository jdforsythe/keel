import { scope } from "@keel/reactive";
// Spec: std.offline, clause "Once the `drain` scope ends, its pending retry posts nothing."
// Seed 1337
// Assumption: the outbox is declared outside any scope (no reactive owner), so its retry is not tied to a scope but to `drain`'s.
// Assumption: a network failure is a rejected fetch; the retry is armed 1 s after the first failure; 70 s passes every retry delay (max 60 s).
import { drain, outbox, send } from "@keel/std-offline";
import fc from "fast-check";
import { afterAll, expect, test } from "vitest";
import type { SimCtx } from "@keel/ctx";
import { Api, OWNER, createServer, edit, inRun } from "./fixtures.ts";

/** A root this file's test makes (k.reactive Module roots: `scope(fn, { detached: true })`), disposed when the file's tests end. */
const root = scope(() => undefined, { detached: true });
afterAll(() => root.dispose());

let n = 0;
const armed = async (ctx: SimCtx, idle: () => Promise<void>, title: string) => {
  const server = createServer();
  server.attach(ctx);
  const o = root.run(() => outbox(`drainscope${++n}.outbox`, Api, {}));
  server.next({ kind: "reject" });
  const sc = scope(
    () => {
      void drain(ctx, o, { owner: OWNER });
    },
    { detached: true },
  );
  await idle();
  await send(ctx, o, "editTodo", edit("t1", title), { base: 0, owner: OWNER });
  expect(server.posts).toHaveLength(1);
  return { server, sc };
};

test("Once the `drain` scope ends, its pending retry posts nothing.", async () => {
  await fc.assert(
    fc.asyncProperty(fc.string({ minLength: 1, maxLength: 8 }), (title) =>
      inRun(async ({ ctx, idle }) => {
        const { server, sc } = await armed(ctx, idle, title);
        sc.dispose();
        ctx.clock.advance(70_000);
        await idle();
        expect(server.posts).toHaveLength(1);
        expect(server.entries()).toEqual([]);
      }),
    ),
    { seed: 1337, numRuns: 10 },
  );
});

test("Control: without ending the `drain` scope the pending retry posts.", async () => {
  await fc.assert(
    fc.asyncProperty(fc.string({ minLength: 1, maxLength: 8 }), (title) =>
      inRun(async ({ ctx, idle }) => {
        const { server, sc } = await armed(ctx, idle, title);
        ctx.clock.advance(70_000);
        await idle();
        expect(server.posts).toHaveLength(2);
        expect(server.entries()).toEqual([{ todoId: "t1", title }]);
        sc.dispose();
      }),
    ),
    { seed: 1337, numRuns: 10 },
  );
});
