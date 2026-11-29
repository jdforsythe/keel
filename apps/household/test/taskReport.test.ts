import { createCtx } from "@keel/ctx";
import { scope, task } from "@keel/reactive";
import { drain } from "@keel/std-offline";
import { afterEach, expect, it, vi } from "vitest";
import { listOutbox as box } from "../modules/shopping/listOutbox.ts";

afterEach(() => {
  vi.restoreAllMocks();
});

/** Let the task's microtask and its rejection run. */
const settle = async (): Promise<void> => {
  for (let i = 0; i < 8; i++) await Promise.resolve();
};

// k.ctx Reports: the outbox's `drain` observes only `net`, so a task that throws beside it still reaches the
// platform's report (on a sim ctx, one `console.error` line), as it would with no observer at all.
it("a task that throws while the outbox drains is reported once", async () => {
  const lines: string[] = [];
  vi.spyOn(console, "error").mockImplementation((line: unknown) => {
    lines.push(String(line));
  });
  const ctx = createCtx({ mode: "sim", seed: 1 });
  // A test's root (k.reactive Module roots): detached, and disposed when the test ends.
  const sc = scope(
    () => {
      drain(ctx, box, { owner: "ada" });
      task(ctx, async () => {
        await ctx.clock.after(0);
        throw new Error("x");
      });
    },
    { detached: true },
  );
  try {
    await settle();
    ctx.clock.advance(1);
    await settle();
    expect(lines).toEqual(["keel.unexpected Error: x"]);
  } finally {
    sc.dispose();
  }
});
