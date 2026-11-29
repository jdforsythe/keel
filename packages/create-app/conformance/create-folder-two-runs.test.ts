// Spec: k.create-folder, clause "Of two `create-app` runs at once into one folder, at most one writes the project and the other exits 1, leaving nothing of its own: E1366 when its listing of the folder held the other's `.keel-create`, with or without `--existing`; E1360 when its listing held the other's finished project, or when it owned `.keel-create` after the other finished, with `--existing` E1361 in both; otherwise E1365, when its link to `.keel-create` was refused (EEXIST: the other's marker exists; ENOENT: the other's removal took its part file), or, where the volume has no hard links, its in-place create of `.keel-create` (EEXIST), or its create of its part file (ENOENT: the other's undo removed the folder that run made). `.keel-create` lists only the plan of the run that owns it, and the refused run removes nothing of the other's but a part file."
// Spec: k.create-folder, clause "A run's `.keel-create` lists the run's own part name, then each file of the plan, then each folder the run makes inside the folder, `/`-ended, deepest first. After a `kill -9` at any moment of the writes, in a new folder and with `--existing` in one holding files and an empty folder, the folder holds one of three: no entry the run made, where a second run exits 0; one part file and no other entry the run made, where a second run exits 0 and leaves no part file; or a `.keel-create` that lists each file of the plan and every other entry the run made, where a second run is E1366 (exit 1), and removing each listed path that exists, in order (`rm` a file, `rmdir` a folder), then `.keel-create`, leaves the folder with the entries and bytes it had before the run (none, for a new folder), and a second run exits 0. On a volume with hard links no `.keel-create` is ever seen empty or missing a path of the plan, with one run or two at once. Where the volume refuses hard links, `create-app` exits 0 and writes the project, and a kill may also leave an empty `.keel-create` and no other entry the run made, where a second run is E1366, and removing `.keel-create` leaves the folder as it was."
// k.create-folder, Folder "Of any number of runs at once into one folder, at most one writes the project and every other exits 1; `.keel-create` lists only the plan of the run that owns it; a run that owns it after another run finished finds that run's files, removes its marker and is refused, leaving the folder as the other left it; and a refused run removes nothing of another's but a part file and, unless killed, leaves nothing of its own."
// k.create-folder, Folder "Right after that claim, before anything else, the run judges the folder again as it did at the start ... where another run wrote the folder and finished between this run's listing and its claim, the run removes its marker and its part file and is refused with that judgement's code, E1360, or E1361 with `--existing` ...; otherwise it adds the empty line and removes its part name."
// This file covers the second clause's "two at once", and the Folder sentence's "any number" for three; the rest of the kill clause is create-folder-marker-kill-sweep.test.ts and create-folder-no-hard-links.test.ts.
// Seed 1337 (recorded; the groups are a fixed list, not drawn). GROUPS pairs and TRIPLES triples of bins are started in one tick into one folder, a new one and with `--existing` one
// holding files and an empty folder. The runs of a group have different plans (the default `client` project, `--adapter node`, which adds three files, and for the third
// `--library @acme/shop`), so a marker's listing says whose plan it is; each plan is the files a lone run with those flags writes into a folder set up the same way. Which run is
// spawned first rotates. Each group is bounded: its folder is polled (a blocking 1 ms wait, then a yield so the children's exits are seen) at most MAX_POLLS times, and a group
// still running then is killed and fails. The runs are in the OS temp folder, which the first case probes for hard links.
// Readings asserted:
// - "at most one writes the project and the other exits 1" (every other, for three): a run that exits 0 wrote the project; every other exit is 1. Folder: "All are refused only
//   where a run made the folder and is refused at its link with ENOENT ... (E1365 each, nothing left)": with `--existing` (the folder exists before) exactly one run exits 0; in a
//   new folder all may exit 1, each E1365, no `.keel-create` seen, and no `shop` left.
// - The refused run's code: its output holds exactly one of E1360, E1361, E1365, E1366; E1361 never without `--existing` and E1360 never with it. What its listing held is not
//   seen from outside, so each refused run is admitted the clause's set, narrowed where the poll tells the situation:
//   - a `.keel-create` listing the refused run's own plan was read: on a volume with hard links a run's marker exists only once its link succeeded, so it owned `.keel-create`
//     and was refused after the claim, by the judgement after it: E1360, or E1361 with `--existing` ("when it owned `.keel-create` after the other finished"). That marker never
//     ends in an empty line (the run adds it only on a pass).
//   - a `.keel-create` listing the winner's plan was read after the refused run had exited: the winner had not finished when the refused run listed the folder or claimed, so its
//     listing held no finished project and it did not own the marker after the winner finished: E1366 or E1365.
// - "no `.keel-create` is ever seen empty ..., with one run or two at once": every `.keel-create` read while polling is non-empty, starts with a part name (PART_NAME), then lists
//   exactly the files of one run's plan and only folders of that run's project; a trailing empty line is no path. "`.keel-create` lists only the plan of the run that owns it":
//   one part name (one run) never lists two plans, and two plans never share a part name. With no winner, no `.keel-create` is read.
// - "writes the project", "leaving nothing of its own" and "removes nothing of the other's but a part file": after all end, the folder holds the winner's project, byte for byte
//   the tree a lone run with its flags writes in a folder of the same name, plus the entries and bytes it held before, and no `.keel-create` or part file. With no winner, the
//   folder holds what it held before (a new folder: no `shop`).
// Not driven here: the late claimer on purpose (a run whose listing comes before another run begins and whose claim comes after that run ends). Timing from outside cannot order
// it and the spec states no seam for it; the poll admits it and judges it when it sees its marker.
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
const GROUPS = 40;
const TRIPLES = 24;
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
/** A marker that ends in an empty line: its last line, after the final newline of the last path, is empty. */
const judged = (text: string): boolean => text.endsWith("\n\n");

type Kind = { label: string; args: string[] };
const CLIENT: Kind = { label: "client", args: [] };
const NODE: Kind = { label: "node", args: ["--adapter", "node"] };
const LIBRARY: Kind = { label: "library", args: ["--library", "@acme/shop"] };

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

async function groups(kinds: Kind[], count: number, flags: string[], setup: (cwd: string) => void): Promise<Tally> {
  const existing = flags.includes("--existing");
  const tally: Tally = {};
  const want = new Map<string, Map<string, string>>();
  const plans = new Map<string, string[]>();
  for (const kind of kinds) {
    const ref = sandbox();
    setup(ref);
    const prior = new Set(tree(join(ref, "shop")).keys());
    const r = await run(["shop", ...kind.args, ...flags], ref);
    expect(r.status, `a lone ${kind.label} run: ${r.out}`).toBe(0);
    const got = tree(join(ref, "shop"));
    want.set(kind.label, got);
    plans.set(kind.label, [...got.keys()].filter((k) => !prior.has(k)).sort());
  }
  expect(plans.get("client"), "the lone client run's files").toEqual(clientSet());
  expect(plans.get("node"), "the lone node run's files").toEqual(nodeSet());
  const planKeys = kinds.map((k) => JSON.stringify(plans.get(k.label)));
  expect(new Set(planKeys).size, "the runs' plans differ").toBe(kinds.length);

  for (let i = 0; i < count; i++) {
    const cwd = sandbox();
    setup(cwd);
    const folder = join(cwd, "shop");
    const before = entries(folder);
    const beforeTree = tree(folder);
    const order = [...kinds.slice(i % kinds.length), ...kinds.slice(0, i % kinds.length)];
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
    const where = `group ${i} ${flags.join(" ")} (${order.map((k) => k.label).join(", ")} in spawn order)`;
    const hung = kids.filter((k) => !k.done);
    for (const k of hung) k.proc.kill("SIGKILL");
    while (kids.some((k) => !k.done)) await yieldToLoop();
    expect(
      hung.map((k) => k.label),
      `${where}: still running after ${MAX_POLLS} polls, killed`,
    ).toEqual([]);

    const ok = kids.filter((k) => k.status === 0);
    const outcome = kids.map((k) => `${k.label} ${String(k.status ?? k.signal)}`).join(", ");
    expect(ok.length, `${where}: more than one wrote: ${outcome}`).toBeLessThanOrEqual(1);
    const winner = ok[0];
    if (existing) expect(winner, `${where}: all refused in a folder no run made: ${outcome}`).toBeDefined();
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
      const kind = kinds.find((k) => JSON.stringify(plans.get(k.label)) === JSON.stringify(files));
      expect(kind, `${where}: a marker lists no run's whole plan:\n${seen.text}`).toBeDefined();
      if (kind === undefined) continue;
      const folders = foldersOf(plans.get(kind.label) ?? []);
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
      const own = listedBy.filter((m) => m.label === k.label);
      for (const m of own)
        expect(
          judged(m.seen.text),
          `${where}: ${k.label} was refused and its marker ended in an empty line:\n${m.seen.text}`,
        ).toBe(false);
      const admitted =
        winner === undefined
          ? ["E1365"]
          : own.length > 0
            ? [existing ? "E1361" : "E1360"]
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
      if (own.length > 0) bump(tally, `refused run's own marker seen, ${code}`);
    }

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

const existingSetup = (cwd: string): void => {
  put(cwd, "shop/notes.txt", "keep\n");
  put(cwd, "shop/sub/deep.txt", "deep\n");
  mkdirSync(join(cwd, "shop/public"), { recursive: true });
};

afterAll(cleanAll);

describe("k.create-folder: runs at once into one folder", () => {
  it("the runs here are on a volume with hard links: a hard link in the OS temp folder succeeds", () => {
    const d = sandbox();
    writeFileSync(join(d, "a"), "a\n");
    linkSync(join(d, "a"), join(d, "b"));
    expect(readFileSync(join(d, "b"), "utf8")).toBe("a\n");
  });

  it(
    `Of two \`create-app\` runs at once into one new folder (${GROUPS} pairs), at most one writes the project and the other exits 1, leaving nothing of its own: E1366, E1360 (also when it owned \`.keel-create\` after the other finished) or E1365 by what it met; \`.keel-create\` lists only the plan of the run that owns it, is never seen empty, and the refused run removes nothing of the other's but a part file`,
    async () => {
      const tally = await groups([CLIENT, NODE], GROUPS, [], () => undefined);
      console.log(`two runs, new folder: ${JSON.stringify(tally)}`);
    },
    T,
  );

  it(
    `Of two \`create-app --existing\` runs at once into one folder holding files and an empty folder (${GROUPS} pairs), at most one writes the project and the other exits 1, leaving nothing of its own: E1366, E1361 (also when it owned \`.keel-create\` after the other finished) or E1365 by what it met; \`.keel-create\` lists only the plan of the run that owns it, is never seen empty, and the refused run removes nothing of the other's but a part file`,
    async () => {
      const tally = await groups([CLIENT, NODE], GROUPS, ["--existing"], existingSetup);
      console.log(`two runs, --existing: ${JSON.stringify(tally)}`);
    },
    T,
  );

  it(
    `Of any number of runs at once into one folder, at most one writes the project and every other exits 1: three \`create-app\` runs at once into one new folder (${TRIPLES} triples), each refused run E1366, E1360 or E1365 by what it met and leaving nothing of its own; \`.keel-create\` lists only the plan of the run that owns it, and a refused run removes nothing of another's but a part file`,
    async () => {
      const tally = await groups([CLIENT, NODE, LIBRARY], TRIPLES, [], () => undefined);
      console.log(`three runs, new folder: ${JSON.stringify(tally)}`);
    },
    T,
  );

  it(
    `Of any number of runs at once into one folder, at most one writes the project and every other exits 1: three \`create-app --existing\` runs at once into one folder holding files and an empty folder (${TRIPLES} triples), each refused run E1366, E1361 or E1365 by what it met and leaving nothing of its own; \`.keel-create\` lists only the plan of the run that owns it, and a refused run removes nothing of another's but a part file`,
    async () => {
      const tally = await groups([CLIENT, NODE, LIBRARY], TRIPLES, ["--existing"], existingSetup);
      console.log(`three runs, --existing: ${JSON.stringify(tally)}`);
    },
    T,
  );
});
