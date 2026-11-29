// Spec: k.create-folder, clause "Of two `create-app` runs at once into one folder, at most one writes the project and the other exits 1; no `.keel-create` ever lists a plan other than that of the run that writes, and the refused run removes nothing of the other's but a `.keel-create.part`."
// Seed 1337 (recorded; the pairs are a fixed list, not drawn). PAIRS pairs of bins are started in one tick into one folder, a new one and with `--existing` one holding files and
// an empty folder. The two runs of a pair have different plans (the default `client` project and `--adapter node`, which adds three files), so a marker's listing says whose
// plan it is; which of the two is spawned first alternates. Each pair is bounded: its folder is polled (a blocking 1 ms wait, then a yield so the children's exits are seen) at
// most MAX_POLLS times, and a pair still running then is killed and fails.
// Readings asserted (the clause is silent on them):
// - "the other exits 1": a run that exits 0 wrote the project, so at most one exits 0 and every other exit is 1. Both may exit 1 ("at most one").
// - The refused run's code: Folder names E1365 for a run refused at the marker ("a `.keel-create` another run made meanwhile refuses it, E1365"); a run that judges the folder
//   after the other's marker or first file exists is refused by the folder's own rules first (E1366 for `.keel-create`, E1360 for a new folder's files, E1361 with
//   `--existing`). Each refused run's output holds one of those four codes; the counts are reported.
// - "no `.keel-create` ever lists a plan other than that of the run that writes": every `.keel-create` read while polling is empty (it lists no plan) or lists `.keel-create.part`
//   and exactly the files of the winner's plan, with only folders of the winner's project besides; with no winner, every one read is empty.
// - "writes the project" and "removes nothing of the other's": after both end, the folder holds the winner's project, byte for byte the tree a lone run with its flags writes
//   in a folder of the same name, plus the entries and bytes it held before, and no `.keel-create` or `.keel-create.part`. With no winner, the folder holds what it held before
//   (a new folder: nothing).
import { type ChildProcess, spawn } from "node:child_process";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { setImmediate as yieldToLoop } from "node:timers/promises";
import { testTime } from "@keel/tooling/test-time";
import { afterAll, describe, expect, it } from "vitest";
import {
  BIN,
  MAX_POLLS,
  PNPM,
  SEED,
  cleanAll,
  clientSet,
  entries,
  envOf,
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
const PART = ".keel-create.part";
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

async function pairs(flags: string[], setup: (cwd: string) => void): Promise<Tally> {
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
    const markers: string[] = [];
    let polls = 0;
    while (kids.some((k) => !k.done) && polls < MAX_POLLS) {
      polls += 1;
      if (existsSync(join(folder, MARKER))) {
        try {
          markers.push(readFileSync(join(folder, MARKER), "utf8"));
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
    for (const k of kids.filter((x) => x.status !== 0)) {
      expect(k.status, `${where}: ${k.label} neither wrote nor exited 1: ${outcome}\n${k.out}`).toBe(1);
      const code = CODES.find((c) => k.out.includes(c));
      expect(code, `${where}: ${k.label} refused with none of ${CODES.join(", ")}\n${k.out}`).toBeDefined();
      bump(tally, `refused ${code ?? "?"}`);
    }
    const winner = ok[0];
    bump(tally, winner === undefined ? "none wrote" : `${winner.label} wrote`);

    const plan = KINDS.find((k) => k.label === winner?.label)?.plan ?? [];
    const folders = foldersOf(plan);
    for (const text of markers) {
      const listed = lines(text);
      if (listed.length === 0) {
        bump(tally, "marker seen empty");
        continue;
      }
      expect(winner, `${where}: a marker listing a plan was seen and no run wrote:\n${text}`).toBeDefined();
      const listedFiles = listed.filter((p) => p !== PART && !p.endsWith("/")).sort();
      expect(listedFiles, `${where}: a marker lists a plan other than the winner's (${winner?.label ?? ""})`).toEqual(
        [...plan].sort(),
      );
      expect(
        listed.filter((p) => p !== PART && p.endsWith("/") && !folders.has(p)),
        `${where}: a marker lists a folder not of the winner's project`,
      ).toEqual([]);
      expect(listed.includes(PART), `${where}: a marker without ${PART}:\n${text}`).toBe(true);
    }

    const left = entries(folder);
    expect(left, where).not.toContain(MARKER);
    expect(left, where).not.toContain(PART);
    const got = tree(folder);
    if (winner === undefined) {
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
  it(
    `Of two \`create-app\` runs at once into one new folder (${PAIRS} pairs), at most one writes the project and the other exits 1; no \`.keel-create\` ever lists a plan other than that of the run that writes, and the refused run removes nothing of the other's but a \`.keel-create.part\``,
    async () => {
      const tally = await pairs([], () => undefined);
      console.log(`two runs, new folder: ${JSON.stringify(tally)}`);
    },
    T,
  );

  it(
    `Of two \`create-app --existing\` runs at once into one folder holding files and an empty folder (${PAIRS} pairs), at most one writes the project and the other exits 1; no \`.keel-create\` ever lists a plan other than that of the run that writes, and the refused run removes nothing of the other's but a \`.keel-create.part\``,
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
