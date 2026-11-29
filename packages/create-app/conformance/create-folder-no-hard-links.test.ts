// Spec: k.create-folder, clause "A run's `.keel-create` lists the run's own part name, then each file of the plan, then each folder the run makes inside the folder, `/`-ended, deepest first. After a `kill -9` at any moment of the writes, in a new folder and with `--existing` in one holding files and an empty folder, the folder holds one of three: no entry the run made, where a second run exits 0; one part file and no other entry the run made, where a second run exits 0 and leaves no part file; or a `.keel-create` that lists each file of the plan and every other entry the run made, where a second run is E1366 (exit 1), and removing each listed path that exists, in order (`rm` a file, `rmdir` a folder), then `.keel-create`, leaves the folder with the entries and bytes it had before the run (none, for a new folder), and a second run exits 0. On a volume with hard links no `.keel-create` is ever seen empty or missing a path of the plan, with one run or two at once. Where the volume refuses hard links, `create-app` exits 0 and writes the project, and a kill may also leave an empty `.keel-create` and no other entry the run made, where a second run is E1366, and removing `.keel-create` leaves the folder as it was."
// This file covers the clause's last sentence; the rest is create-folder-marker-kill-sweep.test.ts.
// k.create-folder, Rules "E1366 the folder holds `.keel-create`, another run's, stopped or still running, which lists that run's paths, or none when empty (fix: make sure no `create-app` runs in the folder; then, where `.keel-create` ends in an empty line, remove each path it lists that exists, in order, then it; otherwise remove it alone, as that run wrote no file of its plan; the message says which)"
// k.create-folder, Folder "Right after that claim, before anything else, the run judges the folder again as it did at the start, on a new listing without its own marker (nor the `._.keel-create` macOS makes beside it on FAT) ..."
// k.create-folder, Folder "Where the link is refused with ENOTSUP, EPERM, EXDEV or EOPNOTSUPP (FAT, exFAT, some network shares), the run removes its part file, creates `.keel-create` only where none is, judges the folder as above, then writes it with the empty line; there `.keel-create` may be seen empty and holds no text but its owner's, a kill between the two leaves it empty, which is E1366 for the next run, and the sweep then removes only it, leaving the folder as it was."
// Read here: on FAT the judgement comes before the write, so a `.keel-create` that holds text holds it with the empty line ("ends in an empty line": the text ends in "\n\n"),
// and E1366's message for it says to remove what it lists, then it; an empty one does not end in an empty line, and the message says to remove it (naming no path).
// "nor the `._.keel-create` macOS makes beside it": a run on FAT, in a new folder and with `--existing`, exits 0 and writes the project whether or not macOS made that file
// beside its marker; the poll records whether it was seen, since the OS, not the test, decides whether to make it.
// Seed 1337 (recorded; the kill moments are a fixed list, not drawn). A part name is `.keel-create.<token>.part`, `<token>` 16 lower-case hex digits (PART_NAME).
// A volume that refuses hard links is a FAT image made and attached with macOS `hdiutil` (no root needed), so those cases run on macOS only; elsewhere the spec names no
// way for a test to make the link fail, and they are skipped. The planted empty `.keel-create` (the state a kill between the in-place create and its write leaves) is judged on
// the FAT volume and on the OS temp folder: the next run's code and exit and the sweep's result are the folder's, whatever made the state.
// Whether a kill lands between the in-place create and the write is chance: the kill sweep on FAT accepts that state and judges it when it comes, and does not require it.
// ASSUMED: on a FAT volume macOS keeps extended attributes in AppleDouble files named `._<name>` beside each entry; those are the OS's, not the run's, and are left out of
// every listing and comparison here.
import { type ChildProcess, spawn, spawnSync } from "node:child_process";
import { existsSync, linkSync, mkdirSync, readFileSync, readdirSync, rmSync, rmdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { setImmediate as yieldToLoop } from "node:timers/promises";
import { fixedTime, testTime } from "@keel/tooling/test-time";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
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
const T = testTime(180_000);
const HDIUTIL = fixedTime(60_000);
const MARKER = ".keel-create";
const MAC = process.platform === "darwin";
const FIX_LISTED = "remove what it lists, then it";
const FIX_ALONE = /\bremove it\b/;
const endsInEmptyLine = (text: string): boolean => text.endsWith("\n\n");

const isOs = (path: string): boolean => path.split("/").some((n) => n.startsWith("._"));
const ents = (dir: string): string[] => entries(dir).filter((e) => !isOs(e));
const files = (dir: string): Map<string, string> => {
  const out = new Map<string, string>();
  for (const [k, v] of tree(dir)) if (!isOs(k)) out.set(k, v);
  return out;
};
const lines = (text: string): string[] =>
  text
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l !== "");
const pause = (ms: number): void => {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
};

let mount = "";
let attached = false;
beforeAll(() => {
  if (!MAC) return;
  const d = sandbox();
  const image = join(d, "fat.dmg");
  mount = join(d, "mnt");
  mkdirSync(mount);
  const made = spawnSync(
    "hdiutil",
    ["create", "-size", "64m", "-fs", "MS-DOS", "-volname", "KEELFAT", "-layout", "NONE", image],
    {
      encoding: "utf8",
      timeout: HDIUTIL,
    },
  );
  expect(made.status, `hdiutil create: ${made.stdout}${made.stderr}`).toBe(0);
  const at = spawnSync("hdiutil", ["attach", "-nobrowse", "-noverify", "-noautoopen", "-mountpoint", mount, image], {
    encoding: "utf8",
    timeout: HDIUTIL,
  });
  expect(at.status, `hdiutil attach: ${at.stdout}${at.stderr}`).toBe(0);
  attached = true;
}, HDIUTIL * 2);

afterAll(() => {
  if (attached) {
    const r = spawnSync("hdiutil", ["detach", mount], { encoding: "utf8", timeout: HDIUTIL });
    if (r.status !== 0) spawnSync("hdiutil", ["detach", "-force", mount], { encoding: "utf8", timeout: HDIUTIL });
  }
  cleanAll();
}, HDIUTIL * 3);

let fatN = 0;
/** A fresh folder on the FAT volume. */
function fatBox(): string {
  fatN += 1;
  const d = join(mount, `run${fatN}`);
  mkdirSync(d);
  return d;
}

/** An empty `.keel-create` and no other entry a run made: the next run is E1366 (exit 1) and changes nothing; removing `.keel-create` leaves the folder as it was; then a run exits 0. */
async function plantedEmpty(cwd: string, setup: (cwd: string) => void, flags: string[]): Promise<void> {
  const folder = join(cwd, "shop");
  setup(cwd);
  mkdirSync(folder, { recursive: true });
  const before = ents(folder);
  const beforeTree = files(folder);
  writeFileSync(join(folder, MARKER), "");
  const where = `an empty .keel-create in ${folder} ${flags.join(" ")}`;
  const refused = await run(["shop", ...flags], cwd);
  expect(refused.status, `${where}\n${refused.out}`).toBe(1);
  expect(refused.out, where).toContain("E1366");
  expect(refused.out, where).toContain(MARKER);
  expect(refused.out, where).toMatch(FIX_ALONE);
  expect(refused.out, `${where}: the message says which`).not.toContain(FIX_LISTED);
  expect(ents(folder), where).toEqual([...before, MARKER].sort());
  expect(readFileSync(join(folder, MARKER), "utf8"), where).toBe("");
  rmSync(join(folder, MARKER));
  expect(ents(folder), where).toEqual(before);
  expect(files(folder), where).toEqual(beforeTree);
  const next = await run(["shop", ...flags], cwd);
  expect(next.status, `${where}\nrun after the sweep: ${next.out}`).toBe(0);
}

const existingSetup = (cwd: string): void => {
  put(cwd, "shop/notes.txt", "keep\n");
  put(cwd, "shop/sub/deep.txt", "deep\n");
  mkdirSync(join(cwd, "shop/public"), { recursive: true });
};

type Moment = { at: "spawn" } | { at: "part" } | { at: "marker"; n: number };
const MOMENTS: Moment[] = [
  { at: "spawn" },
  { at: "part" },
  ...[0, 1, 2, 4, 8].map((n): Moment => ({ at: "marker", n })),
];
const show = (m: Moment): string => (m.at === "marker" ? `the marker and ${m.n} entries` : m.at);

/** Polls until the moment comes (or the marker was seen and is gone, or MAX_POLLS). */
function waitFor(folder: string, before: readonly string[], moment: Moment): void {
  if (moment.at === "spawn") return;
  let marked = false;
  for (let i = 0; i < MAX_POLLS; i++) {
    if (existsSync(join(folder, MARKER))) {
      marked = true;
      if (moment.at === "part") return;
      let made = 0;
      try {
        made = ents(folder).filter((e) => e !== MARKER && !isPart(e) && !before.includes(e)).length;
      } catch {
        // an entry vanished while it was listed: count again on the next poll
      }
      if (made >= moment.n) return;
    } else if (marked) return;
    else if (moment.at === "part" && ents(folder).some(isPart)) return;
    pause(1);
  }
}

function runKilled(
  args: string[],
  cwd: string,
  before: readonly string[],
  moment: Moment,
): Promise<NodeJS.Signals | null> {
  return new Promise((resolve) => {
    const child: ChildProcess = spawn(process.execPath, [BIN, ...args], {
      cwd,
      env: envOf(PNPM),
      stdio: ["pipe", "pipe", "pipe"],
    });
    child.stdin?.on("error", () => {
      // the child may exit before a pipe is closed
    });
    child.on("error", () => resolve(null));
    child.on("close", (_status, signal) => resolve(signal));
    waitFor(join(cwd, "shop"), before, moment);
    child.kill("SIGKILL");
  });
}

describe("k.create-folder: a volume that refuses hard links", () => {
  it.skipIf(!MAC)("the FAT volume refuses hard links", () => {
    const d = fatBox();
    writeFileSync(join(d, "a"), "a\n");
    expect(() => linkSync(join(d, "a"), join(d, "b"))).toThrow();
  });

  it.skipIf(!MAC)(
    "Where the volume refuses hard links, `create-app` exits 0 and writes the project, in a new folder and with `--existing`, and leaves no `.keel-create` or part file",
    async () => {
      const ref = sandbox();
      const r0 = await run(["shop"], ref);
      expect(r0.status, r0.out).toBe(0);
      const want = files(join(ref, "shop"));
      expect([...want.keys()].sort()).toEqual(clientSet());

      const cwd = fatBox();
      const r = await run(["shop"], cwd);
      expect(r.status, r.out).toBe(0);
      expect(files(join(cwd, "shop"))).toEqual(want);
      expect(ents(join(cwd, "shop"))).not.toContain(MARKER);
      expect(ents(join(cwd, "shop")).filter(isPart)).toEqual([]);

      const ex = fatBox();
      existingSetup(ex);
      const e = await run(["shop", "--existing"], ex);
      expect(e.status, e.out).toBe(0);
      const got = files(join(ex, "shop"));
      expect(got.get("notes.txt")).toBe("keep\n");
      expect(got.get("sub/deep.txt")).toBe("deep\n");
      expect([...got.keys()].sort()).toEqual([...clientSet(), "notes.txt", "sub/deep.txt"].sort());
      for (const [k, v] of want) expect(got.get(k), k).toBe(v);
      expect(ents(join(ex, "shop"))).not.toContain(MARKER);
      expect(ents(join(ex, "shop")).filter(isPart)).toEqual([]);
    },
    T,
  );

  it.skipIf(!MAC)(
    "Where the volume refuses hard links, the run judges the folder after its in-place create on a listing without its own marker nor the `._.keel-create` macOS makes beside it on FAT: a run in a new folder and with `--existing` exits 0 and writes the project, and every `.keel-create` seen holding text ends in an empty line",
    async () => {
      const sightings = { appleDouble: 0, marker: 0 };
      for (const [flags, setup] of [
        [[], () => undefined],
        [["--existing"], existingSetup],
      ] satisfies [string[], (cwd: string) => void][]) {
        for (let i = 0; i < 3; i++) {
          const cwd = fatBox();
          setup(cwd);
          const folder = join(cwd, "shop");
          const before = files(folder);
          const where = `${flags.join(" ")} run ${i}`;
          const bad: string[] = [];
          const r = await new Promise<{ status: number | null; out: string }>((resolve) => {
            const child: ChildProcess = spawn(process.execPath, [BIN, "shop", ...flags], {
              cwd,
              env: envOf(PNPM),
              stdio: ["pipe", "pipe", "pipe"],
            });
            let out = "";
            child.stdout?.setEncoding("utf8").on("data", (d: string) => {
              out += d;
            });
            child.stderr?.setEncoding("utf8").on("data", (d: string) => {
              out += d;
            });
            child.stdin?.on("error", () => {
              // the child may exit before a pipe is closed
            });
            child.on("exit", () => {
              child.stdin?.destroy();
            });
            let done = false;
            child.on("close", (status) => {
              done = true;
              resolve({ status, out });
            });
            const poll = async (): Promise<void> => {
              for (let n = 0; n < MAX_POLLS && !done; n++) {
                if (existsSync(join(folder, `._${MARKER}`))) sightings.appleDouble += 1;
                if (existsSync(join(folder, MARKER))) {
                  sightings.marker += 1;
                  try {
                    const text = readFileSync(join(folder, MARKER), "utf8");
                    if (text !== "" && !endsInEmptyLine(text)) bad.push(text);
                  } catch {
                    // removed between the check and the read: the run finished
                  }
                }
                pause(1);
                await yieldToLoop();
              }
              if (!done) child.kill("SIGKILL");
            };
            void poll();
          });
          expect(r.status, `${where}: ${r.out}`).toBe(0);
          expect(bad, `${where}: a marker holding text with no empty line at the end`).toEqual([]);
          const got = files(folder);
          for (const p of clientSet()) expect(got.has(p), `${where}: ${p}`).toBe(true);
          for (const [k, v] of before) expect(got.get(k), `${where}: ${k}`).toBe(v);
          expect(ents(folder), where).not.toContain(MARKER);
          expect(ents(folder).filter(isPart), where).toEqual([]);
        }
      }
      console.log(`no hard links, the judgement after the in-place create: ${JSON.stringify(sightings)}`);
    },
    T,
  );

  it.skipIf(!MAC)(
    "Where the volume refuses hard links, a kill may also leave an empty `.keel-create` and no other entry the run made, where a second run is E1366, and removing `.keel-create` leaves the folder as it was (a planted empty `.keel-create`, new folder and `--existing`)",
    async () => {
      await plantedEmpty(fatBox(), () => undefined, []);
      await plantedEmpty(fatBox(), existingSetup, ["--existing"]);
    },
    T,
  );

  it(
    "E1366 the folder holds `.keel-create`, another run's, stopped or still running, which lists that run's paths, or none when empty (fix: make sure no `create-app` runs in the folder; then, where `.keel-create` ends in an empty line, remove each path it lists that exists, in order, then it; otherwise remove it alone, as that run wrote no file of its plan; the message says which): an empty `.keel-create` in a folder is E1366, exit 1, its message says to remove it, and removing it alone leaves the folder as it was",
    async () => {
      await plantedEmpty(sandbox(), () => undefined, []);
      await plantedEmpty(sandbox(), existingSetup, ["--existing"]);
      const cwd = sandbox();
      put(cwd, "shop/.keel-create", "");
      const r = await run(["shop"], cwd);
      expect(r.out).toContain("create-app");
      expect(r.out).toMatch(FIX_ALONE);
      expect(r.out).not.toContain(FIX_LISTED);
    },
    T,
  );

  it.skipIf(!MAC)(
    "after a `kill -9` at any moment of the writes in a new folder on a volume that refuses hard links, the folder holds no entry the run made, one part file alone, a `.keel-create` listing its own part name first, each file of the plan and every entry the run made, or an empty `.keel-create` alone; in each, what a second run and the sweep do is the clause's",
    async () => {
      const plan = clientSet();
      const seen = { nothing: 0, part: 0, marker: 0, empty: 0, finished: 0 };
      for (const moment of MOMENTS) {
        const cwd = fatBox();
        const folder = join(cwd, "shop");
        const before = ents(folder);
        const signal = await runKilled(["shop"], cwd, before, moment);
        const where = `kill -9 at ${show(moment)}: signal ${String(signal)}`;
        if (signal !== "SIGKILL") {
          seen.finished += 1;
          continue;
        }
        const made = ents(folder).filter((e) => !before.includes(e));
        if (made.includes(MARKER)) {
          const text = readFileSync(join(folder, MARKER), "utf8");
          const paths = lines(text);
          const left = ents(folder);
          const refused = await run(["shop"], cwd);
          expect(refused.status, `${where}\nsecond run: ${refused.out}`).toBe(1);
          expect(refused.out, where).toContain("E1366");
          expect(ents(folder), `the E1366 run changed the folder: ${where}`).toEqual(left);
          if (paths.length === 0) {
            seen.empty += 1;
            expect(made, `an entry beside an empty ${MARKER}: ${where}`).toEqual([MARKER]);
            expect(refused.out, where).toMatch(FIX_ALONE);
            expect(refused.out, `the message says which: ${where}`).not.toContain(FIX_LISTED);
          } else {
            seen.marker += 1;
            expect(
              endsInEmptyLine(text),
              `a marker written in place with no empty line at the end: ${where}\n${text}`,
            ).toBe(true);
            expect(refused.out, where).toContain(FIX_LISTED);
            expect(refused.out, `the message says which: ${where}`).not.toMatch(FIX_ALONE);
            expect(paths[0], where).toMatch(PART_NAME);
            for (const f of plan) expect(paths, `${f} is not listed: ${where}`).toContain(f);
            for (const e of made.filter((x) => x !== MARKER))
              expect(paths, `${e} remains but is not listed: ${where}`).toContain(e);
            for (const p of paths) {
              const full = join(folder, p);
              if (!existsSync(full)) continue;
              if (p.endsWith("/")) {
                for (const n of readdirSync(full)) if (n.startsWith("._")) rmSync(join(full, n));
                rmdirSync(full);
              } else rmSync(full);
            }
          }
          rmSync(join(folder, MARKER));
          expect(ents(folder), where).toEqual(before);
          const next = await run(["shop"], cwd);
          expect(next.status, `${where}\nrun after the sweep: ${next.out}`).toBe(0);
        } else if (made.some(isPart)) {
          seen.part += 1;
          expect(made.filter(isPart), `not one part file: ${where}`).toHaveLength(1);
          expect(
            made.filter((e) => !isPart(e)),
            `an entry beside the part file: ${where}`,
          ).toEqual([]);
          const next = await run(["shop"], cwd);
          expect(next.status, `${where}\nsecond run: ${next.out}`).toBe(0);
          expect(ents(folder).filter(isPart), where).toEqual([]);
        } else {
          seen.nothing += 1;
          expect(made, `an entry of the run with no marker or part file: ${where}`).toEqual([]);
          const next = await run(["shop"], cwd);
          expect(next.status, `${where}\nsecond run: ${next.out}`).toBe(0);
        }
      }
      console.log(`no hard links, kill sweep: ${JSON.stringify(seen)}`);
      expect(seen.finished, `every run finished before its kill: ${JSON.stringify(seen)}`).toBeLessThan(MOMENTS.length);
    },
    T,
  );
});
