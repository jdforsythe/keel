import { defect } from "@keel/schema";
import type { Runner } from "@keel/server";
import type { JobTable, Queue } from "@keel/std-jobs";
import type { ScheduleEntry } from "./ScheduleEntry.ts";
import type { Planned } from "./internal/Planned.ts";
import { entryError } from "./internal/entryError.ts";
import { parseCron } from "./internal/parseCron.ts";
import { runSchedule } from "./internal/runSchedule.ts";

/**
 * A module's schedules (std.schedules) in `modules/<id>/schedules.server.ts`, keyed by module-prefixed ids: a runner
 * that enqueues each entry's job on `queue` at its fire times. List it in the module's `runners`. Throws E2551 for a
 * `cron` or `zone` that does not parse, naming the field, and E2554 for a `job` absent from `queue`, a `job` of another
 * module, or an `input` its job's schema refuses.
 */
export function schedule<T extends JobTable>(
  queue: Queue<T>,
  table: Readonly<Record<string, ScheduleEntry<T>>>,
): Runner {
  const plan: Planned[] = [];
  for (const [id, e] of Object.entries(table)) {
    const zone = e.zone ?? "UTC";
    const why = entryError(e.cron, zone);
    const cron = parseCron(e.cron);
    if (why !== undefined || typeof cron === "string")
      defect("a schedule entry's cron or zone does not parse", {
        code: "E2551",
        data: { schedule: id, reason: typeof cron === "string" ? cron : (why ?? "") },
      });
    const mod = id.split(".")[0];
    const target = Object.hasOwn(queue.table, e.job) ? queue.table[e.job] : undefined;
    if (target === undefined)
      defect("a schedule entry's job is not in the queue", {
        code: "E2554",
        data: { schedule: id, job: String(e.job).slice(0, 40) },
      });
    if (!String(e.job).startsWith(`${mod}.`))
      defect("a schedule entry's job belongs to another module", {
        code: "E2554",
        data: { schedule: id, job: String(e.job).slice(0, 40) },
      });
    const input = target.input.parse(e.input);
    if (!input.ok)
      defect("a schedule entry's input is refused by its job", {
        code: "E2554",
        data: { schedule: id, job: e.job },
        cause: input.error,
      });
    plan.push({ id, cron, zone, job: e.job, input: e.input, once: e.missed !== "skip" });
  }
  const module = Object.keys(table)[0]?.split(".")[0] ?? "";
  return { run: (ctx, signal) => runSchedule(ctx, signal, module, queue, plan) };
}
