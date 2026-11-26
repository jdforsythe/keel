import { serverProcess } from "./serverProcess.ts";
import { TASK_WHERE_NO_PAGE } from "./TASK_WHERE_NO_PAGE.ts";

/**
 * Mark this process as one where no page runs (k.task Where it runs) before any app module evaluates: from here a
 * `task` throws E1209, with its message, and never calls its work.
 */
export function markNoPage(): void {
  serverProcess.on = true;
  serverProcess.message = TASK_WHERE_NO_PAGE;
}
