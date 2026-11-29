import { closeSync, linkSync, openSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { MARKER, MARKER_PART } from "@keel/scaffold/create";

/** The file-system call a run of `markerSteps` makes next; a test drives two runs' steps in any order. */
type MarkerStep = "list" | "sweep" | "create" | "write" | "link" | "unlink" | "drop" | "marker" | "fill";

/** Link errors of a volume without hard links (FAT, exFAT, some network shares): the marker is written in place. */
const NO_LINKS = new Set(["ENOTSUP", "EPERM", "EXDEV", "EOPNOTSUPP"]);
const codeOf = (e: unknown): string =>
  e instanceof Error && "code" in e && typeof e.code === "string" ? e.code : "an error";

/**
 * Makes `.keel-create` (`MARKER`) in folder `dir` whole from this run's own part file `.keel-create.<token>.part`
 * (k.create-folder Folder), yielding the name of each file-system call before it is made; driven to its end it returns,
 * or throws the error that refuses the run. It lists `dir` and removes every part file it found (`MARKER_PART`, whoever
 * made it), creates its own (`wx`), writes `text` to it, and gives it the name `MARKER` as a second link: the link is
 * the claim, refused (EEXIST) where a marker exists, and the run owns the marker exactly when its link succeeds. It then
 * removes its own part name. A link that fails otherwise refuses the run (ENOENT: another run's sweep removed its part
 * first), and a refused run removes its own part, so it leaves nothing. Where the volume has no hard links (`NO_LINKS`),
 * it removes its own part and creates `MARKER` with `wx` in place, then writes it. `made` is given the marker once the
 * run owns it; no part name is put there. `link` stands in for `linkSync` (a test seam).
 */
export function* markerSteps(
  dir: string,
  token: string,
  text: string,
  made: string[],
  link: (from: string, to: string) => void = linkSync,
): Generator<MarkerStep, void, void> {
  const marker = join(dir, MARKER);
  const part = join(dir, `.keel-create.${token}.part`);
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
      made.push(marker);
      try {
        yield "fill";
        writeFileSync(m, text);
      } finally {
        closeSync(m);
      }
      return;
    }
    made.push(marker);
    yield* drop("unlink");
  } catch (e) {
    yield* drop("drop");
    throw e;
  } finally {
    closeSync(fd);
  }
}
