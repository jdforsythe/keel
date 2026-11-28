// The mark alone: this module is imported ahead of every kernel package, so it loads none that makes identities.
import { TASK_WHERE_NO_PAGE, markNoPage } from "@keel/reactive/internal/no-page";
import { diagLine } from "./diagLine.ts";

/** Whether `e`, or an error its `cause` chain holds, is the E1209 refusal. */
const refusal = (e: unknown): boolean => {
  let x = e;
  for (let i = 0; i <= 8 && typeof x === "object" && x !== null; i++) {
    if (Reflect.get(x, "code") === "E1209") return true;
    x = Reflect.get(x, "cause");
  }
  return false;
};

/**
 * Marks this process a server (k.task Where it runs) before the generated entry evaluates any app module: the
 * production entry and `keel dev`'s server module call it first, ahead of their dynamic imports of `topology.ts`, the
 * routes and the runners, so a `task` started while those modules evaluate throws E1209. Returns the entry's startup
 * catch: an E1209 refusal is one `diag` record through the log (k.deploy, docs/OUTPUT.md Server log), never a stack or
 * the thrown text, and the process exits 1 (`true`); any other throw is `false`, for `startFailed`.
 */
export function markServer(): (e: unknown) => boolean {
  markNoPage();
  return (e) => {
    if (!refusal(e)) return false;
    const format = process.env.KEEL_FORMAT === "json" ? "json" : "compact";
    process.stdout.write(`${diagLine(format, { code: "E1209", message: TASK_WHERE_NO_PAGE })}\n`, () =>
      process.exit(1),
    );
    process.exitCode = 1;
    return true;
  };
}
