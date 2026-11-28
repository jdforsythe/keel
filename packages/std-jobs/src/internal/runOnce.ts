import { type Ctx, supervise } from "@keel/ctx";
import { type JsonValue, attempt } from "@keel/schema";
import type { Job } from "../Job.type.ts";
import { Cancelled } from "./Cancelled.schema.ts";
import { Thrown } from "./Thrown.schema.ts";

/**
 * One run of a job: its stored input parsed, `fn` raced against `timeoutMs` on `ctx.clock` (then `a` aborts) and supervised as `jobs.run` (k.supervise): any value it throws, a defect among them, is reported and is `jobs.thrown`. Resolves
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
  if (!parsed.ok)
    switch (parsed.error.code) {
      case "schema.invalid":
        return "keel.fields";
    }
  const t = new AbortController();
  a.signal.addEventListener("abort", () => t.abort(), { once: true });
  // Both sides answer as a `Result`, so the race drops no rejection. The run's own `Result` rides in an object so
  // `supervise` hands it back whole; the bound's wait is cancelled (`jobs.cancelled`) once the run has answered.
  const run = supervise(
    ctx,
    "jobs.run",
    async () => ({ got: await j.fn(parsed.value, ctx, a.signal) }),
    Thrown.make({}),
  );
  const bound = attempt(
    () => ctx.clock.after(j.timeoutMs, t.signal),
    (x) => (x === t.signal.reason ? Cancelled.make({}) : undefined),
  );
  const raced = await Promise.race([run, bound]);
  t.abort();
  await bound;
  if (!raced.ok) return raced.error.code;
  if (raced.value === undefined) {
    a.abort();
    return "jobs.timeout";
  }
  const r = raced.value.got;
  if (!r.ok) return r.error.code;
  return undefined;
}
