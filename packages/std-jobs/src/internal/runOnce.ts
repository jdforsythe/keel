import type { Ctx } from "@keel/ctx";
import { type JsonValue, attempt, err } from "@keel/schema";
import type { Job } from "../Job.type.ts";

/** The bound's answer when a job outlives its `timeoutMs`: the race's other side, as a `Result`. */
const TIMED_OUT = err({ code: "jobs.timeout", message: "jobs.timeout", data: null });

/**
 * One run of a job: its stored input parsed, `fn` raced against `timeoutMs` on `ctx.clock` (then `a` aborts). Resolves
 * undefined for `ok`, else the failure's code: the `err` code, `jobs.timeout`, `jobs.thrown`, or `keel.fields` and
 * `jobs.unknown` for an input or job id the table no longer accepts.
 */
export async function runOnce(
  ctx: Ctx,
  j: Job<unknown> | undefined,
  input: JsonValue,
  a: AbortController,
): Promise<string | undefined> {
  if (j === undefined) return "jobs.unknown";
  const parsed = j.input.parse(input);
  if (!parsed.ok) return "keel.fields";
  const t = new AbortController();
  a.signal.addEventListener("abort", () => t.abort(), { once: true });
  // The bound answers as a `Result`, so the race drops no rejection.
  const bound = attempt(() => ctx.clock.after(j.timeoutMs, t.signal)).then(() => TIMED_OUT);
  const raced = await attempt(() => Promise.race([j.fn(parsed.value, ctx, a.signal), bound]));
  t.abort();
  if (!raced.ok) return "jobs.thrown";
  const r = raced.value;
  if (r === TIMED_OUT) {
    a.abort();
    return "jobs.timeout";
  }
  return r.ok ? undefined : r.error.code;
}
