import { closeSync, linkSync, openSync, readdirSync, rmSync, writeFileSync, writeSync } from "node:fs";
import { join } from "node:path";
import { MARKER, MARKER_PART, partName } from "@keel/scaffold/create";
import { codeOf } from "./codeOf.ts";

/** The file-system call a run of `markerSteps` makes next; a test drives two runs' steps in any order. */
type MarkerStep =
  | "list"
  | "sweep"
  | "create"
  | "write"
  | "link"
  | "judge"
  | "retract"
  | "confirm"
  | "unlink"
  | "drop"
  | "marker"
  | "fill";

/** Link errors of a volume without hard links (FAT, exFAT, some network shares): the marker is written in place. */
const NO_LINKS = new Set(["ENOTSUP", "EPERM", "EXDEV", "EOPNOTSUPP"]);

/**
 * Makes `.keel-create` (`MARKER`) in folder `dir` whole from this run's own part file (`partName`) (k.create-folder
 * Folder), yielding the name of each file-system call before it is made; driven to its end it returns `{ judged }` or
 * nothing, or throws the error that refuses the run. It lists `dir` and removes every part file it found (`MARKER_PART`,
 * whoever made it), creates its own (`wx`), writes `text` to it, and gives it the name `MARKER` as a second link: the
 * link is the claim, refused (EEXIST) where a marker exists, and the run owns the marker exactly when its link
 * succeeds. Then, before anything else, `judge` judges the folder again as the run judged it at the start: a refusal
 * (another run wrote the folder and finished between this run's listing and its claim) removes the marker and the part
 * and is returned as `{ judged }`. Otherwise the run appends an empty line to the marker (ending in one, it says the run
 * judged the folder, so each path it lists that exists is this run's) and removes its own part name. A link that fails
 * otherwise refuses the run (ENOENT: another run's sweep removed its part first), and a refused run removes its own
 * part, so it leaves nothing. Where the volume has no hard links (`NO_LINKS`), it removes its own part, creates
 * `MARKER` with `wx` in place, judges the folder, then writes the text and the empty line at once. `made` is given the
 * marker once the run has judged the folder; no part name is put there. `link` stands in for `linkSync` (a test seam).
 */
export function* markerSteps<J>(
  dir: string,
  token: string,
  text: string,
  made: string[],
  judge: () => J | undefined,
  link: (from: string, to: string) => void = linkSync,
): Generator<MarkerStep, { readonly judged: J } | undefined, void> {
  const marker = join(dir, MARKER);
  const part = join(dir, partName(token));
  yield "list";
  for (const name of readdirSync(dir).filter((n) => MARKER_PART.test(n))) {
    yield "sweep";
    // gone already when its own run removed it in between: what is wanted
    rmSync(join(dir, name), { force: true });
  }
  yield "create";
  const fd = openSync(part, "wx");
  let kept = true;
  /** Removes this run's own part name; no other run makes that name, so nothing else is removed. */
  function* drop(step: MarkerStep): Generator<MarkerStep, void, void> {
    if (!kept) return;
    kept = false;
    yield step;
    rmSync(part, { force: true });
  }
  try {
    yield "write";
    writeFileSync(fd, text);
    yield "link";
    try {
      link(part, marker);
    } catch (e) {
      if (!NO_LINKS.has(codeOf(e))) throw e;
      yield* drop("drop");
      yield "marker";
      const m = openSync(marker, "wx");
      try {
        yield "judge";
        const judged = judge();
        if (judged !== undefined) {
          yield "retract";
          rmSync(marker, { force: true });
          return { judged };
        }
        made.push(marker);
        yield "fill";
        writeFileSync(m, `${text}\n`);
      } finally {
        closeSync(m);
      }
      return undefined;
    }
    yield "judge";
    const judged = judge();
    if (judged !== undefined) {
      yield "retract";
      rmSync(marker, { force: true });
      yield* drop("drop");
      return { judged };
    }
    made.push(marker);
    yield "confirm";
    writeSync(fd, "\n");
    yield* drop("unlink");
  } catch (e) {
    yield* drop("drop");
    throw e;
  } finally {
    closeSync(fd);
  }
  return undefined;
}
