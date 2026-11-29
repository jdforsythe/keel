import { closeSync, fstatSync, linkSync, lstatSync, openSync, rmSync, writeFileSync } from "node:fs";
import type { Stats } from "node:fs";

/** The file-system call a run of `markerSteps` makes next; a test drives two runs' steps in any order. */
type MarkerStep = "remove" | "create" | "write" | "link" | "compare" | "own" | "unlink" | "marker" | "fill";

/** Link errors of a volume without hard links (FAT, exFAT, some network shares): the marker is written in place. */
const NO_LINKS = new Set(["ENOTSUP", "EPERM", "EXDEV", "EOPNOTSUPP"]);
const codeOf = (e: unknown): string =>
  e instanceof Error && "code" in e && typeof e.code === "string" ? e.code : "an error";
const same = (a: Stats | undefined, b: Stats): boolean => a !== undefined && a.ino === b.ino && a.dev === b.dev;
/** A refusal: another run holds the marker's name (E1365, k.create-folder Folder). */
const taken = (): Error => Object.assign(new Error("another run holds .keel-create"), { code: "EEXIST" });

/**
 * Makes `marker` whole from `part` (k.create-folder Folder), yielding the name of each file-system call before it is
 * made; driven to its end it returns, or throws the error that refuses the run. It removes any `part`, creates its own
 * (`wx`) and keeps it open, writes `text`, and gives it the name `marker` as a second link. The run owns the marker
 * only when the marker is its own file (same inode and device as the descriptor), whether the link succeeded or failed
 * with EEXIST because another run linked this run's file; another file there refuses the run (EEXIST). Then it removes
 * `part` if that name still holds its own file. Where the volume has no hard links (`NO_LINKS`), it removes its own
 * `part` and creates `marker` with `wx` in place, then writes it. `made` is given `marker` once the run owns it; `part`
 * is never put there, so an undo removes no `part` another run made. `link` stands in for `linkSync` (a test seam).
 */
export function* markerSteps(
  part: string,
  marker: string,
  text: string,
  made: string[],
  link: (from: string, to: string) => void = linkSync,
): Generator<MarkerStep, void, void> {
  yield "remove";
  rmSync(part, { force: true });
  yield "create";
  const fd = openSync(part, "wx");
  // Read at each check, not once: FAT numbers a file by its first cluster, so an empty file's number changes when written.
  const mine = (): Stats => fstatSync(fd);
  let kept = true;
  /** Removes `part` when it still names this run's file; another run's `part` is left. */
  function* drop(): Generator<MarkerStep, void, void> {
    if (!kept) return;
    kept = false;
    yield "own";
    if (!same(lstatSync(part, { throwIfNoEntry: false }), mine())) return;
    yield "unlink";
    // gone already when another run removed it in between: what is wanted
    rmSync(part, { force: true });
  }
  try {
    yield "write";
    writeFileSync(fd, text);
    yield "link";
    try {
      link(part, marker);
    } catch (e) {
      if (NO_LINKS.has(codeOf(e))) {
        yield* drop();
        yield "marker";
        const m = openSync(marker, "wx");
        made.push(marker);
        try {
          yield "fill";
          writeFileSync(m, text);
        } finally {
          closeSync(m);
        }
        return;
      }
      if (codeOf(e) !== "EEXIST") throw e;
    }
    yield "compare";
    if (!same(lstatSync(marker, { throwIfNoEntry: false }), mine())) throw taken();
    made.push(marker);
    yield* drop();
  } catch (e) {
    yield* drop();
    throw e;
  } finally {
    closeSync(fd);
  }
}
