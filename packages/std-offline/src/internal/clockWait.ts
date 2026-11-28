import type { Ctx } from "@keel/ctx";
import { type Result, attempt } from "@keel/schema";
import type { Config } from "./Config.ts";
import { Failed } from "./Failed.schema.ts";
import { flowOf } from "./flowOf.ts";

/**
 * One of the outbox's waits on `ctx.clock` (a storage write's 10 s bound, a retry's delay), from the next turn on.
 * An abort of `signal` is `offline.failed`. A clock that throws is one of std.outbox's other throws: the first time a
 * value is thrown here it goes on, to the supervisor or task that reports it; the same value thrown again by a later
 * wait of this outbox on this ctx is `offline.failed`, since it is reported already, so one clock fault is one `error`
 * event.
 */
export function clockWait(
  ctx: Ctx,
  c: Config,
  ms: number,
  signal: AbortSignal,
): Promise<Result<undefined, ReturnType<typeof Failed.make>>> {
  const seen = flowOf(c, ctx).clockFaults;
  return attempt(
    async () => {
      await Promise.resolve();
      await ctx.clock.after(ms, signal);
      return undefined;
    },
    (x) => {
      if (x === signal.reason || seen.has(x)) return Failed.make({});
      seen.add(x);
      return undefined;
    },
  );
}
