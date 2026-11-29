import { type Ctx, supervise } from "@keel/ctx";
import { attempt } from "@keel/schema";
import { Rejected } from "../../internal/Rejected.schema.ts";

/** How long a save's shared read of a stored snapshot may take on `ctx.clock` (std.channels). */
const READ_MS = 5_000;

/**
 * `read`, a read of a stored snapshot the process's streams share for one save, or `undefined` when it has not settled
 * within 5,000 ms on `ctx.clock` or failed: one timer per read, cancelled when it settles. The read is supervised as
 * `channels.storage` (k.supervise), so a rejection of any value is reported once, also after the bound has passed.
 */
export async function withinRead(ctx: Ctx, read: Promise<string | null>): Promise<string | null | undefined> {
  const timer = new AbortController();
  // The bound, once it has passed: `undefined`; stopped first, the stop's own code.
  const late = attempt(
    () => ctx.clock.after(READ_MS, timer.signal),
    (x) => (x === timer.signal.reason ? Rejected.make({}) : undefined),
  ).then((waited) => (waited.ok ? undefined : waited.error.code));
  // The read answers as a `Result` and the bound is awaited once aborted, so the race leaves no promise behind.
  const got = supervise(ctx, "channels.storage", () => read, Rejected.make({}));
  const won = await Promise.race([got, late]);
  timer.abort();
  await late;
  if (won === undefined || typeof won === "string") return undefined;
  if (won.ok) return won.value;
  // A failed read, reported once by its supervisor, reads as no snapshot.
  switch (won.error.code) {
    case "channels.rejected":
      return undefined;
  }
}
