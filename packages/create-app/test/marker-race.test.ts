// k.create-folder Folder: runs at once into one folder. Model: each of two runs makes its marker (each file-system call
// of `markerSteps`: list, sweep each part found, create, link, judge the folder after the claim, unlink or drop; in
// place, where the volume has no hard links), then finishes (creates its plan's one file `app.txt` with `wx`, then
// removes its marker). Every interleaving of the two runs' steps is played on a real folder that holds nothing, and at
// every point of every interleaving each live run is also killed (never stepped again) while the other runs to its end.
// Law, with no kill: exactly one run writes `app.txt`; the other is refused (EEXIST or ENOENT at its link, EEXIST at the
// in-place create, or by its judgement after the claim, having claimed after the other finished); a `.keel-create`
// seen at any moment holds the text of the run that last claimed it, never empty where the volume has hard links; no
// step removes `app.txt`, and only the run that claimed the marker removes it; the folder ends holding `app.txt` alone.
// Law, after a kill: following E1366's fix (a marker ending in an empty line: each listed path that exists, then it;
// any other: it alone) leaves the folder holding nothing but part files and, when the other run finished, its
// `app.txt` with its text: the fix never removes a file of a run that finished.
// Steps no step of the other run can observe are made together with the one before them: `write` (the run's own open
// part file, which no other step reads) with `create`; `confirm` (the empty line, which changes no name) and `fill`
// with `judge`, which only reads names, so a kill between them leaves the folder as a kill before `judge` does; and
// in place the stand-in link, which touches no file, with `create`.
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, rmdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { MARKER, MARKER_PART, partName } from "@keel/scaffold/create";
import { fixedTime } from "@keel/tooling/test-time";
import { tempDir } from "@keel/tooling/test-tmp";
import { describe, expect, it } from "vitest";
import { codeOf } from "../src/codeOf.ts";
import { markerSteps } from "../src/markerSteps.ts";

const PLAN = "app.txt";
const TOKEN = ["0123456789abcdef", "fedcba9876543210"];
const TEXT = TOKEN.map((t) => `${partName(t)}\n${PLAN}\n`);
const BODY = ["a\n", "b\n"];
// The interleavings each volume has, the counts docs/rfc/0260-whole-marker.md cites.
const WITH_LINKS = 696;
const WITHOUT_LINKS = 736;
// Each point of a leaf is replayed from a new folder once, and once more per live run killed there: about 65 ms a leaf
// here at a load of 10; 200 ms a leaf bounds that with a margin of three.
const LEAF_MS = fixedTime(200);
const noLinks = (): void => {
  throw Object.assign(new Error("no hard links here"), { code: "ENOTSUP" });
};
const nameOf = (i: number): string => (i === 0 ? "a" : "b");

type Link = ((from: string, to: string) => void) | undefined;
type Outcome = { readonly wrote: boolean; readonly refused: string | undefined };

/** One run: its marker steps, then its plan's file and the marker's removal; returns `judged` when its judgement refused it. */
function* runOf(dir: string, i: number, made: string[], link: Link): Generator<string, string | undefined, void> {
  const marker = join(dir, MARKER);
  // The judgement at the start found the folder empty; judged again, anything but the marker and part files refuses.
  const judge = (): string | undefined =>
    readdirSync(dir).some((n) => n !== MARKER && !MARKER_PART.test(n)) ? "E1360" : undefined;
  const r = yield* markerSteps(dir, TOKEN[i] ?? "", TEXT[i] ?? "", made, judge, link);
  if (r !== undefined) return "judged";
  yield "file";
  try {
    writeFileSync(join(dir, PLAN), BODY[i] ?? "", { flag: "wx" });
  } catch (e) {
    rmSync(marker, { force: true });
    throw e;
  }
  yield "done";
  rmSync(marker, { force: true });
  return undefined;
}

/** E1366's fix: a marker ending in an empty line, each listed path that exists, in order, then it; any other, it alone. */
const fix = (dir: string): string | undefined => {
  const marker = join(dir, MARKER);
  if (!existsSync(marker)) return undefined;
  const text = readFileSync(marker, "utf8");
  const judged = text.endsWith("\n\n");
  if (judged)
    for (const line of text.split("\n").filter((l) => l !== "")) {
      const p = join(dir, line);
      if (!existsSync(p)) continue;
      if (line.endsWith("/")) rmdirSync(p);
      else rmSync(p);
    }
  rmSync(marker);
  return judged ? "judged marker" : "unjudged marker";
};

type Play = {
  readonly order: string;
  readonly outcome: readonly Outcome[];
  readonly seen: readonly string[];
  readonly bad: readonly string[];
  readonly left: readonly string[];
  readonly body: string | undefined;
  readonly made: readonly (readonly string[])[];
  readonly open: readonly number[];
  readonly fixed: string | undefined;
};

/**
 * Plays `order` (`a`/`b` per step; a finished run's turn passes), then kills `victim` if given (it is never stepped
 * again), then runs each live run to its end, `b` first; with a victim, applies E1366's fix at the end.
 */
let plays = 0;
function play(base: string, order: string, link: Link, victim?: number): Play {
  plays += 1;
  const dir = join(base, String(plays));
  mkdirSync(dir);
  const silent = new Set(link === undefined ? ["write", "confirm"] : ["write", "link", "fill"]);
  const made: string[][] = [[], []];
  const runs = [0, 1].map((i) => runOf(dir, i, made[i] ?? [], link));
  const outcome: Outcome[] = [
    { wrote: false, refused: undefined },
    { wrote: false, refused: undefined },
  ];
  const done = [false, false];
  const seen: string[] = [];
  const bad: string[] = [];
  let claimer = -1;
  const names = (): string[] => readdirSync(dir).filter((n) => !MARKER_PART.test(n));
  const step = (i: number): void => {
    const run = runs[i];
    if (run === undefined || done[i] === true) return;
    const before = names();
    try {
      let r = run.next();
      while (r.done !== true && silent.has(r.value)) r = run.next();
      if (r.done === true) {
        done[i] = true;
        outcome[i] = r.value === undefined ? { wrote: true, refused: undefined } : { wrote: false, refused: r.value };
      }
    } catch (e) {
      done[i] = true;
      outcome[i] = { wrote: false, refused: codeOf(e) };
    }
    const after = names();
    if (!before.includes(MARKER) && after.includes(MARKER)) claimer = i;
    for (const n of before)
      if (!after.includes(n) && (n !== MARKER || claimer !== i)) bad.push(`${nameOf(i)} removed ${n}`);
    if (existsSync(join(dir, MARKER))) seen.push(`${claimer} ${readFileSync(join(dir, MARKER), "utf8")}`);
  };
  // The first `next` runs a generator to its first yield and makes no call: one step per run starts it.
  step(0);
  step(1);
  for (const c of order) step(c === "a" ? 0 : 1);
  const open = [0, 1].filter((i) => done[i] !== true);
  if (victim !== undefined) done[victim] = true;
  while (!done[0] || !done[1]) {
    step(1);
    step(0);
  }
  const fixed = victim === undefined ? undefined : fix(dir);
  // A killed run's descriptors are closed; that changes no name in the folder.
  if (victim !== undefined) runs[victim]?.return(undefined);
  return {
    order,
    outcome,
    seen,
    bad,
    left: readdirSync(dir).sort(),
    body: existsSync(join(dir, PLAN)) ? readFileSync(join(dir, PLAN), "utf8") : undefined,
    made,
    open,
    fixed,
  };
}

/** Each seen marker holds the text of the run that last claimed it, whole or (in place) empty. */
const seenLaw = (p: Play, links: boolean, where: string): boolean => {
  let empty = false;
  for (const s of p.seen) {
    const [who = "", ...rest] = s.split(" ");
    const text = rest.join(" ");
    const t = TEXT[Number(who)] ?? "?";
    if (!links && text === "") empty = true;
    else expect([t, `${t}\n`], where).toContain(text);
  }
  return empty;
};

/** Plays every interleaving and every kill; checks both laws; returns the count of each class of leaf and of kill. */
function enumerate(link: Link): { leaves: number; classes: Record<string, number>; kills: Record<string, number> } {
  const base = tempDir("keel-race-");
  const links = link === undefined;
  const classes: Record<string, number> = {};
  const kills: Record<string, number> = {};
  const bump = (t: Record<string, number>, k: string): void => {
    t[k] = (t[k] ?? 0) + 1;
  };
  let leaves = 0;
  const grow = (order: string): void => {
    const here = play(base, order, link);
    for (const victim of here.open) {
      const k = play(base, order, link, victim);
      const where = `order ${order}, ${nameOf(victim)} killed: ${JSON.stringify(k)}`;
      const other = 1 - victim;
      seenLaw(k, links, where);
      expect(k.bad, where).toEqual([]);
      const finished = k.outcome[other]?.wrote === true;
      expect(
        k.left.filter((n) => !MARKER_PART.test(n)),
        where,
      ).toEqual(finished ? [PLAN] : []);
      if (finished) expect(k.body, where).toBe(BODY[other]);
      const over = finished && k.fixed === "unjudged marker";
      bump(kills, `${k.fixed ?? "no marker"}${over ? " beside the other's finished project" : ""}`);
    }
    if (here.open.length > 0) {
      for (const c of here.open) grow(order + nameOf(c));
      return;
    }
    leaves += 1;
    const where = `order ${order}: ${JSON.stringify(here)}`;
    const owners = [0, 1].filter((i) => here.outcome[i]?.wrote === true);
    expect(owners, where).toHaveLength(1);
    const [owner = -1] = owners;
    const other = 1 - owner;
    const empty = seenLaw(here, links, where);
    expect(here.bad, where).toEqual([]);
    const code = here.outcome[other]?.refused;
    expect(["EEXIST", "ENOENT", "judged"], where).toContain(code);
    if (code !== "judged") expect(here.made[other], where).toEqual([]);
    expect(here.left, where).toEqual([PLAN]);
    expect(here.body, where).toBe(BODY[owner]);
    bump(classes, `${nameOf(owner)} writes, the other ${code ?? ""}${empty ? ", marker seen empty" : ""}`);
  };
  grow("");
  rmSync(base, { recursive: true, force: true });
  return { leaves, classes, kills };
}

describe("two runs at once into one folder, each finishing", () => {
  it(
    "with hard links: one writes in every interleaving; a late claimer is refused by its judgement; after a kill anywhere, E1366's fix keeps a finished run's file",
    () => {
      const r = enumerate(undefined);
      expect(r.leaves).toBe(WITH_LINKS);
      // ENOENT: the other's sweep took this run's part before its link; judged: it claimed after the other finished.
      expect(r.classes).toEqual({
        "a writes, the other EEXIST": 260,
        "a writes, the other ENOENT": 28,
        "a writes, the other judged": 60,
        "b writes, the other EEXIST": 260,
        "b writes, the other ENOENT": 28,
        "b writes, the other judged": 60,
      });
      // 240 kills fall between a late claimer's link and its judgement, over the other's finished project.
      expect(r.kills).toEqual({
        "judged marker": 1268,
        "no marker": 1212,
        "unjudged marker": 82,
        "unjudged marker beside the other's finished project": 240,
      });
    },
    WITH_LINKS * LEAF_MS,
  );

  it(
    "without hard links (the marker made in place): the same, a marker seen empty only between its create and its fill",
    () => {
      const r = enumerate(noLinks);
      expect(r.leaves).toBe(WITHOUT_LINKS);
      // Each writer's marker is seen empty between its in-place create and its fill, holding no other run's text.
      expect(r.classes).toEqual({
        "a writes, the other EEXIST, marker seen empty": 212,
        "a writes, the other judged, marker seen empty": 156,
        "b writes, the other EEXIST, marker seen empty": 212,
        "b writes, the other judged, marker seen empty": 156,
      });
      // 624 kills leave an empty marker (before its judgement and fill) beside the other's finished project.
      expect(r.kills).toEqual({
        "judged marker": 1160,
        "no marker": 1258,
        "unjudged marker": 214,
        "unjudged marker beside the other's finished project": 624,
      });
    },
    WITHOUT_LINKS * LEAF_MS,
  );

  it("both are refused only above the marker steps: a refused run's undo removes the folder before the other creates its part", () => {
    const dir = join(tempDir("keel-race-"), "shop");
    mkdirSync(dir);
    const never = (): undefined => undefined;
    const a = markerSteps(dir, TOKEN[0] ?? "", TEXT[0] ?? "", [], never);
    const b = markerSteps(dir, TOKEN[1] ?? "", TEXT[1] ?? "", [], never);
    const go = (run: Generator<string, unknown, void>, n: number): string | undefined => {
      try {
        for (let i = 0; i < n; i++) run.next();
      } catch (e) {
        return codeOf(e);
      }
      return undefined;
    };
    // A: start, list, create, write; B: start, list (A's part), sweep it; A: link fails ENOENT, drop.
    expect(go(a, 4)).toBeUndefined();
    expect(go(b, 3)).toBeUndefined();
    expect(go(a, 1)).toBeUndefined();
    expect(go(a, 2)).toBe("ENOENT");
    // A made the folder, so its undo removes it, empty now; B's create then fails ENOENT.
    rmdirSync(dir);
    expect(go(b, 1)).toBe("ENOENT");
    expect(existsSync(dir)).toBe(false);
  });
});
