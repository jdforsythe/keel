import { TASK_WHERE_NO_PAGE } from "@keel/reactive/internal";
import type { Io } from "../types/Io.ts";
import type { OutRecord } from "../types/OutRecord.ts";
import type { RunResult } from "../types/RunResult.ts";
import type { TaskRefusal } from "./TaskRefusal.type.ts";
import { makeDiag } from "./makeDiag.ts";
import { respond } from "./respond.ts";
import { sniffFormat } from "./sniffFormat.ts";
import { summary } from "./summary.ts";

/**
 * The result of a command whose evaluation of app code started a task (k.task Where it runs): one E1209 record naming
 * the module, never a stack or the thrown text, with the command's other records on stdout, exit 1.
 */
export function taskRefusedRun(
  at: TaskRefusal,
  argv: readonly string[],
  io: Io,
): RunResult & { readonly records: readonly OutRecord[] } {
  const diags = [makeDiag("E1209", TASK_WHERE_NO_PAGE, { ...at, see: "k.task" })];
  return respond([...diags, summary(argv[0] ?? "keel", diags, {})], io, {
    command: argv[0] ?? "keel",
    format: sniffFormat(argv),
  });
}
