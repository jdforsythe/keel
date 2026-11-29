import { randomBytes } from "node:crypto";
import { closeSync, existsSync, lstatSync, mkdirSync, openSync, readdirSync, rmSync, rmdirSync } from "node:fs";
import { writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { MARKER, MARKER_PART, partName } from "@keel/scaffold/create";
import { linkEscapes } from "@keel/scaffold/links";
import type { Stop } from "./Stop.ts";
import { codeOf } from "./codeOf.ts";
import { markerSteps } from "./markerSteps.ts";
import { realOf } from "./realOf.ts";

/** Lets the event loop run, so a SIGINT or SIGTERM that arrived during the last write reaches its handler. */
const turn = (): Promise<void> => new Promise((done) => setImmediate(done));

/** A run's token: 16 lower-case hex digits, so its part file `.keel-create.<token>.part` is its own (k.create-folder Folder). */
const drawToken = (): string => randomBytes(8).toString("hex");

/**
 * Writes `files` (keyed from the folder) under `abs`, all or nothing (k.create-folder Folder): every path of the plan is
 * judged first as k.scaffold Links says (`{ linked }`, E1357, nothing written), and a part name (`MARKER_PART`) that
 * holds anything but a file is `{ notFile }`, in a folder that exists or one that appears between the check and its
 * making; the names the tool reserves are not judged as links, since each is made by
 * an exclusive create or a link, neither of which follows one. Then `.keel-create` (`MARKER`) is made (`markerSteps`:
 * whole from this run's own `.keel-create.<token>.part` on a volume with hard links; in place elsewhere; another run's
 * marker there is `{ failed }`), listing that part name, then every file, then every folder inside `abs` the run makes
 * (`/`-ended, deepest first). Right after its claim the run judges the folder again (`judge`, the caller's judgement at
 * the start on a new listing): a refusal there, another run having written the folder and finished, is `{ judged }`,
 * the marker and the part removed. Each folder is made and each file created only where nothing is
 * (`wx`), never replaced, and the marker is removed last. The writes are asynchronous, so a signal is handled while one
 * is in flight. A write that fails (`{ failed }`, E1365), or a signal (`{ stopped }`, E1367) that `interrupted` settles
 * with during a write or `stopped` reports between two, removes the files this run made, then the folders it made
 * inside the folder, then the marker, then the folder and the folders above it that it made, all synchronously before
 * the promise settles; a file is created synchronously before its text is written, and that write cannot create it
 * again, so a caller that exits then leaves nothing behind, whether or not the write in flight ever settles. A kill no
 * handler sees leaves nothing of the run in the folder, its part file alone (which the next run removes), or a marker,
 * which the next run names (E1366): whole where the volume has hard links, perhaps empty elsewhere, and ending in an
 * empty line once the run judged the folder. `written` is told each path after its write, `link` stands in for
 * `linkSync` and `token` for the run's drawn token (test seams); without `judge` the folder is not judged again.
 */
export async function writePlan<J = never>(
  abs: string,
  files: ReadonlyMap<string, string>,
  seams: {
    readonly stopped?: (() => Stop | undefined) | undefined;
    readonly interrupted?: Promise<Stop> | undefined;
    readonly written?: ((path: string) => void) | undefined;
    readonly link?: ((from: string, to: string) => void) | undefined;
    readonly token?: (() => string) | undefined;
    readonly judge?: (() => J | undefined) | undefined;
  } = {},
): Promise<
  | { readonly ok: true }
  | { readonly linked: string }
  | { readonly notFile: string }
  | { readonly failed: string; readonly reason: string }
  | { readonly stopped: Stop }
  | { readonly judged: J }
> {
  const paths = [...files.keys()].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  // A folder this run makes holds no link, so only an existing one is judged; its ancestors are never read.
  /** The judgement of a folder that exists: a plan path whose write a link leads out, or a part name that is no file. */
  const existing = (): { readonly linked: string } | { readonly notFile: string } | undefined => {
    const real = realOf(abs);
    const linked = paths.find((p) => linkEscapes(real, join(real, p)));
    if (linked !== undefined) return { linked };
    const notFile = readdirSync(abs).find(
      (n) => MARKER_PART.test(n) && lstatSync(join(abs, n), { throwIfNoEntry: false })?.isFile() === false,
    );
    return notFile === undefined ? undefined : { notFile };
  };
  const fresh = !existsSync(abs);
  if (!fresh) {
    const refused = existing();
    if (refused !== undefined) return refused;
  }
  /** The folder and the folders above it that this run made, outermost first. */
  const madeOuter: string[] = [];
  /** The folders inside the folder that this run made, in the order made. */
  const madeInner: string[] = [];
  const madeFiles: string[] = [];
  const marker = join(abs, MARKER);
  const token = (seams.token ?? drawToken)();
  const rmdirOwn = (d: string): void => {
    try {
      rmdirSync(d);
    } catch {
      // not empty: something else wrote into it, so it is not this run's to remove
    }
  };
  /** Removes what this run made: files, then the folders inside, then the marker, then the folder and those above. */
  const undo = (): void => {
    for (const f of [...madeFiles].reverse()) if (f !== marker) rmSync(f, { force: true });
    for (const d of [...madeInner].reverse()) rmdirOwn(d);
    if (madeFiles.includes(marker)) rmSync(marker, { force: true });
    for (const d of [...madeOuter].reverse()) rmdirOwn(d);
  };
  const before = seams.stopped?.();
  if (before !== undefined) return { stopped: before };
  if (fresh) {
    let top: string | undefined;
    try {
      top = mkdirSync(abs, { recursive: true });
      for (let at = abs; top !== undefined; at = dirname(at)) {
        madeOuter.unshift(at);
        if (at === top || dirname(at) === at) break;
      }
    } catch (e) {
      return { failed: ".", reason: codeOf(e) };
    }
    // Made by someone else between the check and the making: judged as a folder that existed.
    if (top === undefined) {
      const refused = existing();
      if (refused !== undefined) return refused;
    }
  }
  /** The folders under `abs` on the way to `dir` that do not exist yet, made in order. */
  const mkdirs = (dir: string): void => {
    const missing: string[] = [];
    for (let at = dir; at !== abs && !existsSync(at); at = dirname(at)) missing.unshift(at);
    for (const d of missing) {
      mkdirSync(d);
      madeInner.push(d);
    }
  };
  // Every folder under `abs` this run will make, `/`-ended, deepest first: listed after the files, so removing what the
  // marker lists in order (files, then folders, each once empty) leaves the folder as it was (k.create-folder Folder).
  const folders = new Set<string>();
  for (const p of paths)
    for (let at = dirname(p); at !== "." && !existsSync(join(abs, at)); at = dirname(at)) folders.add(`${at}/`);
  const listed = [...paths, ...[...folders].sort((a, b) => (a < b ? 1 : a > b ? -1 : 0))];
  const steps: readonly (readonly [string, string, string])[] = [
    [MARKER, marker, `${[partName(token), ...listed].join("\n")}\n`],
    ...paths.map((p): readonly [string, string, string] => [p, join(abs, p), files.get(p) ?? ""]),
  ];
  const never = new Promise<never>(() => {});
  const interrupted = (seams.interrupted ?? never).then((stop) => ({ stop }));
  /**
   * Creates `target` only where nothing is, at once (`wx`, synchronous), so the file is in `madeFiles` before any
   * signal can be handled; then writes `text` into it asynchronously with `r+`, which never creates a file. A write
   * still in flight at a signal can therefore leave nothing once the undo removed the path.
   */
  const create = (target: string, text: string): Promise<undefined> => {
    closeSync(openSync(target, "wx"));
    madeFiles.push(target);
    return writeFile(target, text, { flag: "r+" }).then(() => undefined);
  };
  const judge = seams.judge ?? ((): J | undefined => undefined);
  /**
   * Makes the marker whole or not at all and judges the folder after the claim (`markerSteps`), every call
   * synchronous, so no signal is handled in between; resolves with the judgement's refusal, if any.
   */
  const createMarker = (text: string): Promise<{ readonly judged: J } | undefined> => {
    const run = markerSteps(abs, token, text, madeFiles, judge, seams.link);
    let step = run.next();
    while (step.done !== true) step = run.next();
    return Promise.resolve(step.value);
  };
  for (const [p, target, text] of steps) {
    let writing: Promise<{ readonly judged: J } | undefined>;
    try {
      mkdirs(dirname(target));
      writing = p === MARKER ? createMarker(text) : create(target, text);
    } catch (e) {
      undo();
      return { failed: p, reason: codeOf(e) };
    }
    const outcome = await Promise.race([
      writing.then(
        (r) => (r === undefined ? { done: true } : r),
        (e: unknown) => ({ reason: codeOf(e) }),
      ),
      interrupted,
    ]);
    if ("judged" in outcome) {
      // The marker and the part are removed already; only the folders this run made are left to try.
      undo();
      return { judged: outcome.judged };
    }
    if ("stop" in outcome) {
      // The file in flight is already in `madeFiles`, and its write can no longer create it (`create`).
      undo();
      return { stopped: outcome.stop };
    }
    if ("reason" in outcome) {
      undo();
      return { failed: p, reason: outcome.reason };
    }
    if (p !== MARKER) seams.written?.(p);
    await turn();
    const signal = seams.stopped?.();
    if (signal !== undefined) {
      undo();
      return { stopped: signal };
    }
  }
  rmSync(marker, { force: true });
  return { ok: true };
}
