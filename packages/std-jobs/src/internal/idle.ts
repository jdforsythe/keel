import type { Ctx } from "@keel/ctx";
import { attempt } from "@keel/schema";
import { Cancelled } from "./Cancelled.schema.ts";
import type { Chan } from "./Chan.ts";

/** Wait `ms` on `ctx.clock` (forever for `Infinity`), or until `c` wakes after version `v`, or `signal` aborts. */
export async function idle(
  ctx: Ctx,
  c: Pick<Chan, "v" | "wake">,
  v: number,
  ms: number,
  signal: AbortSignal,
): Promise<void> {
  if (c.v !== v || signal.aborted) return;
  const a = new AbortController();
  const end = (): void => a.abort();
  c.wake.add(end);
  signal.addEventListener("abort", end, { once: true });
  try {
    // A wake or an abort ends the wait: the clock's wait is then cancelled (`jobs.cancelled`), and with no bound the
    // wait is the abort itself.
    const until =
      ms < Number.POSITIVE_INFINITY
        ? ctx.clock.after(Math.max(0, ms), a.signal)
        : new Promise<void>((done) => a.signal.addEventListener("abort", () => done(), { once: true }));
    const waited = await attempt(
      () => until,
      (x) => (x === a.signal.reason ? Cancelled.make({}) : undefined),
    );
    if (!waited.ok && waited.error.code === "jobs.cancelled") return;
  } finally {
    c.wake.delete(end);
    signal.removeEventListener("abort", end);
  }
}
