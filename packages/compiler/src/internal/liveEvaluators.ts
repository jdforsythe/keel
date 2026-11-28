import type { ChildProcess } from "node:child_process";
import { rmSync } from "node:fs";

/** One evaluator the command holds: its process once started, and the folders it lives in. */
type Held = { child: ChildProcess | undefined; readonly dirs: string[] };

const live = new Set<Held>();
const SIGNALS = ["SIGINT", "SIGTERM"] as const;

const killAll = (): void => {
  for (const h of live) {
    h.child?.kill("SIGKILL");
    for (const d of h.dirs) rmSync(d, { recursive: true, force: true });
  }
};
/** On an interrupt: every live evaluator ends; with no other listener the command then ends as Node would. */
const onSignal = (signal: NodeJS.Signals): void => {
  killAll();
  if (process.listenerCount(signal) === 1) {
    stopWatching();
    process.kill(process.pid, signal);
  }
};
const startWatching = (): void => {
  process.on("exit", killAll);
  for (const s of SIGNALS) process.on(s, onSignal);
};
function stopWatching(): void {
  process.off("exit", killAll);
  for (const s of SIGNALS) process.off(s, onSignal);
}

/**
 * The command's live evaluators (k.evaluator End). `hold` is called before an evaluator's working folder is made and
 * returns its slot: each folder it lives in (its working folder and its bundle's, k.evaluator Start) is added to
 * `dirs` as it is known, and `child` is set once it is started; `release` once it has ended. While any is held, the
 * command's `exit`, `SIGINT` and `SIGTERM` end each with `SIGKILL` and remove its folders, which the code that started
 * it no longer gets to. The watch is in place before any folder exists, so an interrupt arriving while one is made
 * waits for the command's next turn, when the slot names it. An interrupt with no other listener then ends the command
 * as it would have ended without this one.
 */
export const liveEvaluators = {
  hold(dirs: readonly string[]): Held {
    if (live.size === 0) startWatching();
    const h: Held = { child: undefined, dirs: [...dirs] };
    live.add(h);
    return h;
  },
  release(h: Held): void {
    if (!live.delete(h)) return;
    if (live.size === 0) stopWatching();
  },
};
