// Spec: k.create-folder, clause "Of two `create-app` runs at once into one folder, at most one writes the project and the other exits 1, leaving nothing of its own: E1366 when its listing of the folder held the other's `.keel-create`, with or without `--existing`; E1360 when its listing held the other's finished project, or with `--existing` E1361; otherwise E1365, when its link to `.keel-create` was refused (EEXIST: the other's marker exists; ENOENT: the other's removal took its part file), or, where the volume has no hard links, its in-place create of `.keel-create` (EEXIST), or its create of its part file (ENOENT: the other's undo removed the folder that run made), or when it owned `.keel-create` after the other finished and met a file of the other's plan at an exclusive create. No `.keel-create` ever lists a plan other than that of the run that writes, and the refused run removes nothing of the other's but a part file."
// Spec: k.create-folder, clause "A run's `.keel-create` lists the run's own part name, then each file of the plan, then each folder the run makes inside the folder, `/`-ended, deepest first. After a `kill -9` at any moment of the writes, in a new folder and with `--existing` in one holding files and an empty folder, the folder holds one of three: no entry the run made, where a second run exits 0; one part file and no other entry the run made, where a second run exits 0 and leaves no part file; or a `.keel-create` that lists each file of the plan and every other entry the run made, where a second run is E1366 (exit 1), and removing each listed path that exists, in order (`rm` a file, `rmdir` a folder), then `.keel-create`, leaves the folder with the entries and bytes it had before the run (none, for a new folder), and a second run exits 0. On a volume with hard links no `.keel-create` is ever seen empty or missing a path of the plan, with one run or two at once. Where the volume refuses hard links, `create-app` exits 0 and writes the project, and a kill may also leave an empty `.keel-create` and no other entry the run made, where a second run is E1366, and removing `.keel-create` leaves the folder as it was."
// This file covers the second clause's "two at once"; the rest of it is create-folder-marker-kill-sweep.test.ts and create-folder-no-hard-links.test.ts.
// Seed 1337 (recorded; the pairs are a fixed list, not drawn). PAIRS pairs of bins are started in one tick into one folder, a new one and with `--existing` one holding files and
// an empty folder. The two runs of a pair have different plans (the default `client` project and `--adapter node`, which adds three files), so a marker's listing says whose
// plan it is; which of the two is spawned first alternates. Each pair is bounded: its folder is polled (a blocking 1 ms wait, then a yield so the children's exits are seen) at
// most MAX_POLLS times, and a pair still running then is killed and fails. The runs are in the OS temp folder, which the first case probes for hard links.
// Readings asserted:
// - "at most one writes the project and the other exits 1": a run that exits 0 wrote the project; every other exit is 1. Folder: "Both are refused only where a run made the folder
//   and is refused at its link with ENOENT ... (E1365 each, nothing left)": with `--existing` (the folder exists before) exactly one run exits 0; in a new folder both may exit 1,
//   each E1365, no `.keel-create` seen, and no `shop` left.
// - The refused run's code: its output holds exactly one of E1360, E1361, E1365, E1366; E1361 never without `--existing` and E1360 never with it. What its listing held is not
//   seen from outside, so each refused run is admitted the clause's set, narrowed where the poll tells the situation: when a `.keel-create` listing the winner's plan is read after
//   the refused run has exited, the winner had not finished when the refused run listed the folder, so its listing held no finished project and the code is E1366 or E1365, not
//   E1360 or E1361. A marker listing the refused run's own plan is the clause's last E1365 situation (it owned `.keel-create` after the other finished), so that run's code is E1365.
// - "On a volume with hard links no `.keel-create` is ever seen empty ..., with one run or two at once": every `.keel-create` read while polling is non-empty, starts with a part
//   name (PART_NAME), then lists exactly the files of one run's plan and only folders of that run's project. "No `.keel-create` ever lists a plan other than that of the run that
//   writes" is read with Folder's "never holds a text but that of the run that owns it": a marker lists the plan of the run that owns it, the winner's, or the refused run's own in
//   the E1365 situation above; one part name (one run) never lists two plans, and the two plans never share a part name. With no winner, no `.keel-create` is read.
// - "writes the project", "leaving nothing of its own" and "removes nothing of the other's but a part file": after both end, the folder holds the winner's project, byte for byte
//   the tree a lone run with its flags writes in a folder of the same name, plus the entries and bytes it held before, and no `.keel-create` or part file. With no winner, the
//   folder holds what it held before (a new folder: no `shop`).
import { type ChildProcess, spawn } from "node:child_process";
import { existsSync, linkSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { setImmediate as yieldToLoop } from "node:timers/promises";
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
  nodeSet,
  put,
  run,
  sandbox,
  tree,
} from "./create-bin-support.ts";

void SEED;
const PAIRS = 40;
const T = testTime(300_000);
const MARKER = ".keel-create";
const CODES = ["E1360", "E1361", "E1365", "E1366"];

const pause = (ms: number): void => {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
};
const lines = (text: string): string[] =>
  text
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l !== "");

type Kind = { label: string; args: string[]; plan: string[] };
const KINDS: Kind[] = [
  { label: "client", args: [], plan: clientSet() },
  { label: "node", args: ["--adapter", "node"], plan: nodeSet() },
];

type Child = {
  label: string;
  done: boolean;
  status: number | null;
  signal: NodeJS.Signals | null;
  out: string;
  proc: ChildProcess;
};
function start(kind: Kind, flags: string[], cwd: string): Child {
  const proc = spawn(process.execPath, [BIN, "shop", ...kind.args, ...flags], {
    cwd,
    env: envOf(PNPM),
    stdio: ["pipe", "pipe", "pipe"],
  });
  const c: Child = { label: kind.label, done: false, status: null, signal: null, out: "", proc };
  proc.stdout?.setEncoding("utf8").on("data", (d: string) => {
    c.out += d;
  });
  proc.stderr?.setEncoding("utf8").on("data", (d: string) => {
    c.out += d;
  });
  proc.stdin?.on("error", () => {
    // the child may exit before a pipe is closed
  });
  proc.on("exit", () => {
    proc.stdin?.destroy();
  });
  proc.on("close", (status, signal) => {
    c.status = status;
    c.signal = signal;
    c.done = true;
  });
  proc.on("error", (e) => {
    c.out += String(e);
    c.done = true;
  });
  return c;
}

/** The folders of a project's file paths, `/`-ended. */
const foldersOf = (paths: readonly string[]): Set<string> => {
  const out = new Set<string>();
  for (const p of paths) {
    const parts = p.split("/");
    for (let i = 1; i < parts.length; i++) out.add(`${parts.slice(0, i).join("/")}/`);
  }
  return out;
};

type Tally = Record<string, number>;
const bump = (t: Tally, k: string): void => {
  t[k] = (t[k] ?? 0) + 1;
};

type Seen = { text: string; at: number; gone: Set<string> };

async function pairs(flags: string[], setup: (cwd: string) => void): Promise<Tally> {
  const existing = flags.includes("--existing");
  const tally: Tally = {};
  const want = new Map<string, Map<string, string>>();
  for (const kind of KINDS) {
    const ref = sandbox();
    setup(ref);
    const r = await run(["shop", ...kind.args, ...flags], ref);
    expect(r.status, `a lone ${kind.label} run: ${r.out}`).toBe(0);
    want.set(kind.label, tree(join(ref, "shop")));
  }
  for (let i = 0; i < PAIRS; i++) {
    const cwd = sandbox();
    setup(cwd);
    const folder = join(cwd, "shop");
    const before = entries(folder);
    const beforeTree = tree(folder);
    const order = i % 2 === 0 ? KINDS : [...KINDS].reverse();
    const kids = order.map((k) => start(k, flags, cwd));
    const markers: Seen[] = [];
    let polls = 0;
    while (kids.some((k) => !k.done) && polls < MAX_POLLS) {
      polls += 1;
      // The children seen exited before this poll, so before this read.
      const gone = new Set(kids.filter((k) => k.done).map((k) => k.label));
      if (existsSync(join(folder, MARKER))) {
        try {
          markers.push({ text: readFileSync(join(folder, MARKER), "utf8"), at: polls, gone });
        } catch {
          // removed between the check and the read
        }
      }
      pause(1);
      await yieldToLoop();
    }
    const where = `pair ${i} ${flags.join(" ")} (${order.map((k) => k.label).join(" first, ")})`;
    const hung = kids.filter((k) => !k.done);
    for (const k of hung) k.proc.kill("SIGKILL");
    while (kids.some((k) => !k.done)) await yieldToLoop();
    expect(
      hung.map((k) => k.label),
      `${where}: still running after ${MAX_POLLS} polls, killed`,
    ).toEqual([]);

    const ok = kids.filter((k) => k.status === 0);
    const outcome = kids.map((k) => `${k.label} ${String(k.status ?? k.signal)}`).join(", ");
    expect(ok.length, `${where}: both wrote: ${outcome}`).toBeLessThanOrEqual(1);
    const winner = ok[0];
    if (existing) expect(winner, `${where}: both refused in a folder no run made: ${outcome}`).toBeDefined();
    bump(tally, winner === undefined ? "none wrote" : `${winner.label} wrote`);

    // Every marker read: whole, a part name first, then one run's plan; one part name, one plan.
    const owner = new Map<string, string>();
    const listedBy: { label: string; seen: Seen }[] = [];
    for (const seen of markers) {
      const listed = lines(seen.text);
      expect(listed.length, `${where}: a \`.keel-create\` was seen empty`).toBeGreaterThan(0);
      const [first = "", ...rest] = listed;
      expect(first, `${where}: a marker whose first line is no part name:\n${seen.text}`).toMatch(PART_NAME);
      const files = rest.filter((p) => !p.endsWith("/")).sort();
      const kind = KINDS.find((k) => JSON.stringify([...k.plan].sort()) === JSON.stringify(files));
      expect(kind, `${where}: a marker lists no run's whole plan:\n${seen.text}`).toBeDefined();
      if (kind === undefined) continue;
      const folders = foldersOf(kind.plan);
      expect(
        rest.filter((p) => p.endsWith("/") && !folders.has(p)),
        `${where}: a marker lists a folder not of the ${kind.label} project`,
      ).toEqual([]);
      expect(owner.get(first) ?? kind.label, `${where}: one part name lists two plans`).toBe(kind.label);
      owner.set(first, kind.label);
      listedBy.push({ label: kind.label, seen });
    }
    expect(new Set(owner.values()).size, `${where}: two plans share a part name`).toBe(owner.size);
    if (winner === undefined)
      expect(
        listedBy.map((m) => m.label),
        `${where}: a marker was read and no run wrote`,
      ).toEqual([]);

    for (const k of kids.filter((x) => x.status !== 0)) {
      expect(k.status, `${where}: ${k.label} neither wrote nor exited 1: ${outcome}\n${k.out}`).toBe(1);
      const codes = CODES.filter((c) => k.out.includes(c));
      expect(codes, `${where}: ${k.label} not refused with exactly one of ${CODES.join(", ")}\n${k.out}`).toHaveLength(
        1,
      );
      const code = codes[0] ?? "?";
      const admitted =
        winner === undefined
          ? ["E1365"]
          : listedBy.some((m) => m.label === k.label)
            ? ["E1365"]
            : listedBy.some((m) => m.label === winner.label && m.seen.gone.has(k.label))
              ? ["E1365", "E1366"]
              : existing
                ? ["E1361", "E1365", "E1366"]
                : ["E1360", "E1365", "E1366"];
      expect(admitted, `${where}: ${k.label} refused with ${code}, not one the clause admits here\n${k.out}`).toContain(
        code,
      );
      if (code === "E1366") expect(k.out, `${where}: ${k.label}'s E1366 names no .keel-create`).toContain(MARKER);
      bump(tally, `refused ${code}`);
    }
    for (const m of listedBy) if (m.label !== winner?.label) bump(tally, "refused run's own marker seen");

    const left = entries(folder);
    expect(left, where).not.toContain(MARKER);
    expect(left.filter(isPart), `${where}: a part file is left`).toEqual([]);
    const got = tree(folder);
    if (winner === undefined) {
      if (before.length === 0 && !existing)
        expect(existsSync(folder), `${where}: no run wrote, and the folder a run made is left`).toBe(false);
      expect(got, `${where}: no run wrote, and the folder changed`).toEqual(beforeTree);
      for (const e of before) expect(left, `${where}: ${e} was removed`).toContain(e);
    } else {
      const expected = new Map([...beforeTree, ...(want.get(winner.label) ?? new Map<string, string>())]);
      expect([...got.keys()].sort(), `${where}: the folder is not the winner's project and what it held`).toEqual(
        [...expected.keys()].sort(),
      );
      for (const [k, v] of expected) expect(got.get(k), `${where}: ${k}`).toBe(v);
      for (const e of before) expect(left, `${where}: ${e} was removed`).toContain(e);
    }
  }
  return tally;
}

afterAll(cleanAll);

describe("k.create-folder: two runs at once into one folder", () => {
  it("the runs here are on a volume with hard links: a hard link in the OS temp folder succeeds", () => {
    const d = sandbox();
    writeFileSync(join(d, "a"), "a\n");
    linkSync(join(d, "a"), join(d, "b"));
    expect(readFileSync(join(d, "b"), "utf8")).toBe("a\n");
  });

  it(
    `Of two \`create-app\` runs at once into one new folder (${PAIRS} pairs), at most one writes the project and the other exits 1, leaving nothing of its own, with E1366, E1360 (or with \`--existing\` E1361) or E1365 by what its listing held; no \`.keel-create\` ever lists a plan other than that of the run that writes, none is ever seen empty, and the refused run removes nothing of the other's but a part file`,
    async () => {
      const tally = await pairs([], () => undefined);
      console.log(`two runs, new folder: ${JSON.stringify(tally)}`);
    },
    T,
  );

  it(
    `Of two \`create-app --existing\` runs at once into one folder holding files and an empty folder (${PAIRS} pairs), at most one writes the project and the other exits 1, leaving nothing of its own, with E1366, E1360 (or with \`--existing\` E1361) or E1365 by what its listing held; no \`.keel-create\` ever lists a plan other than that of the run that writes, none is ever seen empty, and the refused run removes nothing of the other's but a part file`,
    async () => {
      const tally = await pairs(["--existing"], (cwd) => {
        put(cwd, "shop/notes.txt", "keep\n");
        put(cwd, "shop/sub/deep.txt", "deep\n");
        mkdirSync(join(cwd, "shop/public"), { recursive: true });
      });
      console.log(`two runs, --existing: ${JSON.stringify(tally)}`);
    },
    T,
  );
});
