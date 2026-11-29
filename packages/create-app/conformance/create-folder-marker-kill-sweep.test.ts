// Spec: k.create-folder, clause "A run's `.keel-create` lists the run's own part name, then each file of the plan, then each folder the run makes inside the folder, `/`-ended, deepest first. After a `kill -9` at any moment of the writes, in a new folder and with `--existing` in one holding files and an empty folder, the folder holds one of three: no entry the run made, where a second run exits 0; one part file and no other entry the run made, where a second run exits 0 and leaves no part file; or a `.keel-create` that lists each file of the plan and every other entry the run made, where a second run is E1366 (exit 1), and removing each listed path that exists, in order (`rm` a file, `rmdir` a folder), then `.keel-create`, leaves the folder with the entries and bytes it had before the run (none, for a new folder), and a second run exits 0. On a volume with hard links no `.keel-create` is ever seen empty or missing a path of the plan, with one run or two at once. Where the volume refuses hard links, `create-app` exits 0 and writes the project, and a kill may also leave an empty `.keel-create` and no other entry the run made, where a second run is E1366, and removing `.keel-create` leaves the folder as it was."
// The clause's last sentence (a volume that refuses hard links) is create-folder-no-hard-links.test.ts; "two at once" is create-folder-two-runs.test.ts, which polls the marker of two runs.
// Seed 1337 (recorded; the kill moments are a fixed list, not drawn). SIGKILL is sent at spawn, once a part file or `.keel-create` exists, and once `.keel-create`
// exists with N further entries beside it, for several N (polled with a blocking `Atomics.wait`, no timer API), so runs are killed before, during and after the marker is made,
// whatever the machine's speed. The poll is bounded by MAX_POLLS. Every run the kill reached is judged in whichever of the three states it left; at least MIN_KILLED runs must
// leave a `.keel-create`, since the moments after the marker are most of the run. A run that finished before the kill is not judged by the states, only by what the poll saw.
// A part name is `.keel-create.<token>.part`, `<token>` 16 lower-case hex digits (PART_NAME); "the run's own part name" is the one part file a killed run leaves beside its
// marker, when one is left. "Ever seen": on every poll of every run, a `.keel-create` that exists is read whole, and must be non-empty, start with a part name and list each file of the plan. The runs are in the OS temp folder, which the
// first case probes for hard links (a `linkSync` there must succeed), so "on a volume with hard links" holds for every run judged here.
// The marker's syntax is the spec's: one path per line, relative to the folder, a folder ending in `/`, `.keel-create` itself not listed, and an empty line once the run judged
// the folder after its claim ("ends in an empty line": the text ends in "\n\n").
// k.create-folder, Folder "A `kill -9` between the claim and that judgement leaves a `.keel-create` that lists the run's paths, which may be the other run's files, and does not end in an empty line, and its part file: that run wrote no file of its plan."
// k.create-folder, Folder "A run removes `.keel-create` last, so a run killed mid-write leaves a folder E1366 names, its `.keel-create` ending in an empty line; removing each listed path that exists, in order, then `.keel-create`, leaves the folder as it was before the run (empty, when the run made it)."
// k.create-folder, Rules "E1366 the folder holds `.keel-create`, another run's, stopped or still running, which lists that run's paths, or none when empty (fix: make sure no `create-app` runs in the folder; then, where `.keel-create` ends in an empty line, remove each path it lists that exists, in order, then it; otherwise remove it alone, as that run wrote no file of its plan; the message says which)"
// The two kill times a marker tells apart: one with an entry of the plan beside it (killed mid-write, after the judgement) must end in an empty line, and E1366's message
// says to remove what it lists, then it; one that does not end in an empty line (killed between the claim and the judgement) has only its run's part file beside it, and the
// message says to remove it (and names none of its paths). Each state is then put right by the fix its message names: the sweep of its paths and the marker, or the marker
// alone, after which only the part file remains and the next run removes it. A marker ending in an empty line with nothing of the plan beside it (killed after the judgement,
// before the first file) is swept as the first. Which kill time a run meets is chance, so no count of either is required.
import { type ChildProcess, spawn } from "node:child_process";
import { existsSync, linkSync, readFileSync, rmSync, rmdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { testTime } from "@keel/tooling/test-time";
import { afterAll, describe, expect, it } from "vitest";
import {
  BIN,
  MAX_POLLS,
  PART_NAME,
  PNPM,
  SEED,
  cleanAll,
  clientSet,
  entries,
  envOf,
  isPart,
  put,
  run,
  sandbox,
  tree,
} from "./create-bin-support.ts";

void SEED;
const T = testTime(110_000);
const MARKER = ".keel-create";
/** When the kill is sent: at spawn, at the first of a part file or `.keel-create`, or once the marker exists with `n` further entries beside it. */
type Moment = { at: "spawn" } | { at: "part" } | { at: "marker"; n: number };
const MOMENTS: Moment[] = [
  { at: "spawn" },
  { at: "part" },
  ...[0, 1, 2, 3, 4, 6, 8, 12].map((n): Moment => ({ at: "marker", n })),
];
const MIN_KILLED = 3;
const FIX_LISTED = "remove what it lists, then it";
const FIX_ALONE = /\bremove it\b/;
const endsInEmptyLine = (text: string): boolean => text.endsWith("\n\n");
const show = (m: Moment): string => (m.at === "marker" ? `the marker and ${m.n} entries` : m.at);

const pause = (ms: number): void => {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
};
const lines = (text: string): string[] =>
  text
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l !== "");

/** What a `.keel-create` read at one moment says is wrong with it: empty, a first line that is no part name, or missing a file of the plan. */
function judgeMarker(text: string, plan: readonly string[]): string[] {
  const paths = lines(text);
  if (paths.length === 0) return ["a `.keel-create` was seen empty"];
  const first = PART_NAME.test(paths[0] ?? "")
    ? []
    : [`a \`.keel-create\` was seen whose first line ${String(paths[0])} is no part name`];
  return [...first, ...plan.filter((f) => !paths.includes(f)).map((f) => `a \`.keel-create\` was seen without ${f}`)];
}
/** The part files at the top of `folder`. */
const partsIn = (folder: string): string[] => {
  try {
    return entries(folder).filter(isPart);
  } catch {
    return [];
  }
};

/** Polls `folder` until the moment comes (or the marker was seen and is gone, or MAX_POLLS); reads every `.keel-create` it sees and returns what was wrong with any. */
function waitFor(folder: string, before: readonly string[], moment: Moment, plan: readonly string[]): string[] {
  const seen: string[] = [];
  if (moment.at === "spawn") return seen;
  let marked = false;
  for (let i = 0; i < MAX_POLLS; i++) {
    const marker = join(folder, MARKER);
    if (existsSync(marker)) {
      marked = true;
      try {
        seen.push(...judgeMarker(readFileSync(marker, "utf8"), plan));
      } catch {
        // removed between the check and the read: the run finished
      }
      if (moment.at === "part") return seen;
      let made = 0;
      try {
        made = entries(folder).filter((e) => e !== MARKER && !isPart(e) && !before.includes(e)).length;
      } catch {
        // an entry vanished while it was listed: count again on the next poll
      }
      if (made >= moment.n) return seen;
    } else if (marked) return seen;
    else if (moment.at === "part" && partsIn(folder).length > 0) return seen;
    pause(1);
  }
  return seen;
}

type Ended = { status: number | null; signal: NodeJS.Signals | null; seen: string[] };
function runKilled(
  args: string[],
  cwd: string,
  before: readonly string[],
  moment: Moment,
  plan: readonly string[],
): Promise<Ended> {
  return new Promise((resolve) => {
    const child: ChildProcess = spawn(process.execPath, [BIN, ...args], {
      cwd,
      env: envOf(PNPM),
      stdio: ["pipe", "pipe", "pipe"],
    });
    child.stdin?.on("error", () => {
      // the child may exit before a pipe is closed
    });
    let seen: string[] = [];
    child.on("error", () => resolve({ status: null, signal: null, seen }));
    child.on("close", (status, signal) => resolve({ status, signal, seen }));
    seen = waitFor(join(cwd, "shop"), before, moment, plan);
    child.kill("SIGKILL");
  });
}

/** Removes what the marker lists, in order (a file with rm, a folder with rmdir, each only where it exists), then the marker. */
function undo(folder: string, paths: string[]): void {
  for (const p of paths) {
    const full = join(folder, p);
    if (!existsSync(full)) continue;
    if (p.endsWith("/")) rmdirSync(full);
    else rmSync(full);
  }
  rmSync(join(folder, MARKER));
}

/** Every listed folder comes after every listed path inside it. */
function foldersAfterContents(paths: string[]): string | undefined {
  for (const [i, p] of paths.entries()) {
    if (!p.endsWith("/")) continue;
    const last = paths.reduce((acc, q, j) => (q !== p && q.startsWith(p) ? j : acc), -1);
    if (last > i) return `${p} (position ${i}) precedes ${paths[last] ?? ""} (position ${last})`;
  }
  return undefined;
}

/** The run's own part name first, then the files, then the folders: no file after the first folder. */
function order(paths: string[]): string | undefined {
  if (!PART_NAME.test(paths[0] ?? "")) return `the first line is ${String(paths[0])}, no part name`;
  const rest = paths.slice(1);
  const firstFolder = rest.findIndex((p) => p.endsWith("/"));
  if (firstFolder === -1) return undefined;
  const late = rest.slice(firstFolder).find((p) => !p.endsWith("/"));
  return late === undefined ? undefined : `the file ${late} is listed after the folder ${rest[firstFolder] ?? ""}`;
}

type Sweep = { flags: string[]; setup: (cwd: string) => void };
type Count = { killed: number; nothing: number; part: number; marker: number; judged: number; unjudged: number };

async function sweep({ flags, setup }: Sweep): Promise<Count> {
  const count: Count = { killed: 0, nothing: 0, part: 0, marker: 0, judged: 0, unjudged: 0 };
  const plan = clientSet();
  for (const moment of MOMENTS) {
    const cwd = sandbox();
    const folder = join(cwd, "shop");
    setup(cwd);
    const before = entries(folder);
    const beforeTree = tree(folder);
    const r = await runKilled(["shop", ...flags], cwd, before, moment, plan);
    const where = `kill -9 at ${show(moment)}: status ${String(r.status)} signal ${String(r.signal)}`;
    expect(r.seen, where).toEqual([]);
    if (r.signal !== "SIGKILL") continue;
    count.killed += 1;
    const made = entries(folder).filter((e) => !before.includes(e));
    if (made.includes(MARKER)) {
      count.marker += 1;
      const text = readFileSync(join(folder, MARKER), "utf8");
      const paths = lines(text);
      expect(paths.length, where).toBeGreaterThan(0);
      expect(order(paths), where).toBeUndefined();
      expect(foldersAfterContents(paths), where).toBeUndefined();
      for (const f of plan) expect(paths, `${f} is not listed: ${where}`).toContain(f);
      for (const e of made.filter((x) => x !== MARKER))
        expect(paths, `${e} remains but is not listed: ${where}`).toContain(e);
      const parts = made.filter(isPart);
      expect(parts.length, `more than one part file beside the marker: ${where}`).toBeLessThanOrEqual(1);
      for (const e of parts) expect(e, `a part file that is not the marker's first line: ${where}`).toBe(paths[0]);
      const judged = endsInEmptyLine(text);
      const ofPlan = made.filter((e) => e !== MARKER && !isPart(e));
      if (ofPlan.length > 0)
        expect(judged, `a marker beside ${ofPlan.join(", ")} does not end in an empty line: ${where}\n${text}`).toBe(
          true,
        );
      if (!judged)
        expect(parts, `a marker with no empty line at the end and not its part file beside it: ${where}`).toHaveLength(
          1,
        );
      const left = entries(folder);
      const refused = await run(["shop", ...flags], cwd);
      expect(refused.status, `${where}\nsecond run: ${refused.out}`).toBe(1);
      expect(refused.out, where).toContain("E1366");
      expect(entries(folder), `the E1366 run changed the folder: ${where}`).toEqual(left);
      if (judged) {
        count.judged += 1;
        expect(refused.out, where).toContain(FIX_LISTED);
        expect(refused.out, `the message says which: ${where}`).not.toMatch(FIX_ALONE);
        undo(folder, paths);
        expect(entries(folder), where).toEqual(before);
        expect(tree(folder), where).toEqual(beforeTree);
        const next = await run(["shop", ...flags], cwd);
        expect(next.status, `${where}\nrun after the sweep: ${next.out}`).toBe(0);
      } else {
        count.unjudged += 1;
        expect(refused.out, where).toMatch(FIX_ALONE);
        expect(refused.out, `the message says which: ${where}`).not.toContain(FIX_LISTED);
        rmSync(join(folder, MARKER));
        expect([...entries(folder)].sort(), `removing it alone: ${where}`).toEqual([...before, ...parts].sort());
        expect(new Map([...tree(folder)].filter(([k]) => !isPart(k))), `removing it alone: ${where}`).toEqual(
          beforeTree,
        );
        const next = await run(["shop", ...flags], cwd);
        expect(next.status, `${where}\nrun after removing it alone: ${next.out}`).toBe(0);
        expect(entries(folder).filter(isPart), `a part file left after the next run: ${where}`).toEqual([]);
      }
    } else if (made.some(isPart)) {
      count.part += 1;
      expect(made.filter(isPart), `not one part file: ${where}`).toHaveLength(1);
      expect(
        made.filter((e) => !isPart(e)),
        `an entry beside the part file: ${where}`,
      ).toEqual([]);
      const next = await run(["shop", ...flags], cwd);
      expect(next.status, `${where}\nsecond run: ${next.out}`).toBe(0);
      expect(entries(folder).filter(isPart), where).toEqual([]);
    } else {
      count.nothing += 1;
      expect(made, `an entry of the run with no marker or part file: ${where}`).toEqual([]);
      expect(tree(folder), where).toEqual(beforeTree);
      const next = await run(["shop", ...flags], cwd);
      expect(next.status, `${where}\nsecond run: ${next.out}`).toBe(0);
    }
  }
  return count;
}

afterAll(cleanAll);

describe("k.create-folder: the folder after a kill -9", () => {
  it("the runs here are on a volume with hard links: a hard link in the OS temp folder succeeds", () => {
    const d = sandbox();
    writeFileSync(join(d, "a"), "a\n");
    linkSync(join(d, "a"), join(d, "b"));
    expect(readFileSync(join(d, "b"), "utf8")).toBe("a\n");
  });

  it(
    "after a `kill -9` at any moment of the writes in a new folder, the folder holds no entry the run made (a second run exits 0), one part file alone (a second run exits 0 and leaves no part file), or a `.keel-create` listing the run's own part name first, each file of the plan and every entry the run made (a second run is E1366, exit 1; removing each listed path that exists, in order, then `.keel-create`, leaves no entries, and a second run exits 0); on a volume with hard links no `.keel-create` is ever seen empty, without a part name first, or missing a path of the plan, with one run; a `.keel-create` beside a file of the plan ends in an empty line (E1366: remove what it lists, then it), one that does not has only its part file beside it (E1366: remove it), and following that fix leaves the folder as it was before the run, but for the part file the next run removes",
    async () => {
      const count = await sweep({ flags: [], setup: () => undefined });
      console.log(`kill sweep, new folder: ${JSON.stringify(count)}`);
      expect(
        count.marker,
        `too few runs were killed after the marker was made: ${JSON.stringify(count)}`,
      ).toBeGreaterThanOrEqual(MIN_KILLED);
    },
    T,
  );

  it(
    "after a `kill -9` at any moment of the writes with `--existing` in a folder holding files and an empty folder, the folder holds no entry the run made (a second run exits 0), one part file alone (a second run exits 0 and leaves no part file), or a `.keel-create` listing the run's own part name first, each file of the plan and every entry the run made (a second run is E1366, exit 1; removing each listed path that exists, in order, then `.keel-create`, leaves the entries and bytes it had before the run, and a second run exits 0); on a volume with hard links no `.keel-create` is ever seen empty, without a part name first, or missing a path of the plan, with one run; a `.keel-create` beside a file of the plan ends in an empty line (E1366: remove what it lists, then it), one that does not has only its part file beside it (E1366: remove it), and following that fix leaves the folder as it was before the run, but for the part file the next run removes",
    async () => {
      const count = await sweep({
        flags: ["--existing"],
        setup: (cwd) => {
          put(cwd, "shop/notes.txt", "keep\n");
          put(cwd, "shop/sub/deep.txt", "deep\n");
          put(cwd, "shop/public/.hold", "");
          rmSync(join(cwd, "shop/public/.hold"));
          expect(entries(join(cwd, "shop"))).toContain("public/");
        },
      });
      console.log(`kill sweep, --existing: ${JSON.stringify(count)}`);
      expect(
        count.marker,
        `too few runs were killed after the marker was made: ${JSON.stringify(count)}`,
      ).toBeGreaterThanOrEqual(MIN_KILLED);
    },
    T,
  );
});
