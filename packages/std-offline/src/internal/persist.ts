import { type Ctx, supervise } from "@keel/ctx";
import { task } from "@keel/reactive";
import { type Result, attempt, err } from "@keel/schema";
import type { Config } from "./Config.ts";
import { Failed } from "./Failed.schema.ts";
import { flowOf } from "./flowOf.ts";

/**
 * Writes the outbox's entries that `ctx` holds to `ctx.storage` under `keel.outbox.<id>` as `{ entries }` JSON. A `set` that throws or
 * rejects with any value, a defect among them, is supervised as `offline.storage` (k.supervise): reported once, it is `offline.failed`, as is a write not settled 10 s after it began on `ctx.clock`; the timer is cancelled when the write
 * settles, and a clock that throws (reported as `offline.storage`) leaves the write unbounded. A write given up at that bound that lands later is
 * followed by one more write of the outbox as memory then holds it.
 */
export async function persist(ctx: Ctx, c: Config): Promise<Result<null, ReturnType<typeof Failed.make>>> {
  const stop = new AbortController();
  let gone = false;
  const { held, kept } = flowOf(c, ctx);
  const entries = [...c.store.get("entries").filter((e) => held.has(e.key)), ...kept];
  const text = JSON.stringify({ entries });
  const written = supervise(
    ctx,
    "offline.storage",
    async () => {
      await ctx.storage.set(`keel.outbox.${c.id}`, text);
      return null;
    },
    Failed.make({}),
  );
  // The write after a late landing is the last one tried, a task of the outbox's scope: when it fails too (reported
  // by its supervisor), storage keeps what landed last.
  if (c.live)
    c.root?.run(() =>
      task(ctx, async () => {
        const w = await written;
        if ((!w.ok && w.error.code === "offline.failed") || !gone) return;
        const again = await persist(ctx, c);
        if (!again.ok && again.error.code === "offline.failed") return;
      }),
    );
  // The bound's wait is cancelled when the write settles (an `err` here, not reported); a clock that throws is
  // reported under the same supervisor and leaves the write unbounded.
  const waited = supervise(
    ctx,
    "offline.storage",
    () =>
      attempt(
        async () => {
          await Promise.resolve();
          await ctx.clock.after(10_000, stop.signal);
        },
        (x) => (x === stop.signal.reason ? Failed.make({}) : undefined),
      ),
    Failed.make({}),
  );
  const bound = waited.then((w) =>
    !w.ok && w.error.code === "offline.failed" ? ("unbounded" as const) : ("late" as const),
  );
  try {
    const won = await Promise.race([written, bound]);
    const answer = won === "unbounded" ? await written : won;
    if (answer !== "late") return answer;
    gone = true;
    return err(Failed.make({}));
  } finally {
    stop.abort();
    await bound;
  }
}
