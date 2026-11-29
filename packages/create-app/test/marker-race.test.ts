// k.create-folder Folder: two runs at once into one folder. Law, over every interleaving of two runs' marker steps
// (each file-system call of `markerSteps`: list, sweep each part found, create, write, link, unlink or drop; and in
// place, where the volume has no hard links), on a folder that holds nothing: exactly one run owns `.keel-create`, the
// other is refused (EEXIST or ENOENT at its link, or EEXIST at the in-place create); a `.keel-create` seen at any moment
// holds the text of the run that owns it at the end, never empty where the volume has hard links; no step removes an
// entry that is not a part file; a refused run puts nothing in `made`; at the end the folder holds the owner's marker
// alone.
import { existsSync, mkdirSync, readFileSync, readdirSync, rmdirSync } from "node:fs";
import { join } from "node:path";
import { MARKER, MARKER_PART } from "@keel/scaffold/create";
import { fixedTime } from "@keel/tooling/test-time";
import { tempDir } from "@keel/tooling/test-tmp";
import { describe, expect, it } from "vitest";
import { markerSteps } from "../src/markerSteps.ts";

const TEXT = ["A\n", "B\n"];
const TOKEN = ["0123456789abcdef", "fedcba9876543210"];
// The interleavings each volume has, the counts docs/rfc/0260-whole-marker.md cites.
const WITH_LINKS = 308;
const WITHOUT_LINKS = 3242;
// Each leaf is replayed from a new folder once per prefix of its order: about 5 ms a leaf here at a load of 20, so
// 50 ms a leaf bounds the file-system work with a margin of ten.
const LEAF_MS = 50;
const noLinks = (): void => {
  throw Object.assign(new Error("no hard links here"), { code: "ENOTSUP" });
};
const codeOf = (e: unknown): string =>
  e instanceof Error && "code" in e && typeof e.code === "string" ? e.code : "an error";

type Leaf = {
  readonly order: string;
  readonly refused: readonly (string | undefined)[];
  /** The marker's text after each step at which it exists. */
  readonly seen: readonly string[];
  /** Entries other than part files that a step removed. */
  readonly lost: readonly string[];
  readonly left: readonly string[];
  readonly marker: string | undefined;
  readonly made: readonly (readonly string[])[];
};

/** Runs both runs' steps in `order` (`a`/`b` per step; a finished run's turn passes), then each to its end, `b` first. */
function play(
  order: string,
  link: ((from: string, to: string) => void) | undefined,
): Leaf & { readonly open: readonly string[] } {
  const dir = tempDir("keel-race-");
  const made: string[][] = [[], []];
  const runs = [0, 1].map((i) => markerSteps(dir, TOKEN[i] ?? "", TEXT[i] ?? "", made[i] ?? [], link));
  const refused: (string | undefined)[] = [undefined, undefined];
  const done = [false, false];
  const seen: string[] = [];
  const lost: string[] = [];
  const kept = (): string[] => readdirSync(dir).filter((n) => !MARKER_PART.test(n));
  const step = (i: number): void => {
    const run = runs[i];
    if (run === undefined || done[i] === true) return;
    const before = kept();
    try {
      if (run.next().done === true) done[i] = true;
    } catch (e) {
      done[i] = true;
      refused[i] = codeOf(e);
    }
    const after = kept();
    for (const n of before) if (!after.includes(n)) lost.push(n);
    if (existsSync(join(dir, MARKER))) seen.push(readFileSync(join(dir, MARKER), "utf8"));
  };
  // The first `next` runs a generator to its first yield and makes no call: one step per run starts it.
  step(0);
  step(1);
  for (const c of order) step(c === "a" ? 0 : 1);
  const open = ["a", "b"].filter((_, i) => done[i] !== true);
  while (!done[0] || !done[1]) {
    step(1);
    step(0);
  }
  return {
    order,
    refused,
    seen,
    lost,
    left: readdirSync(dir).sort(),
    marker: existsSync(join(dir, MARKER)) ? readFileSync(join(dir, MARKER), "utf8") : undefined,
    made,
    open,
  };
}

/** Every leaf: each order of steps, extended one step at a time until neither run has a step left. */
function leaves(link: ((from: string, to: string) => void) | undefined): Leaf[] {
  const out: Leaf[] = [];
  const grow = (order: string): void => {
    const here = play(order, link);
    if (here.open.length === 0) out.push(here);
    else for (const c of here.open) grow(order + c);
  };
  grow("");
  return out;
}

/** Checks the law on every leaf; returns the count of each (owner, refused code, marker seen empty) class. */
const law = (all: readonly Leaf[], links: boolean): Map<string, number> => {
  const classes = new Map<string, number>();
  for (const leaf of all) {
    const where = `order ${leaf.order}: ${JSON.stringify(leaf)}`;
    const owners = [0, 1].filter((i) => leaf.refused[i] === undefined);
    expect(owners, where).toHaveLength(1);
    const [owner = -1] = owners;
    const other = 1 - owner;
    for (const text of leaf.seen) {
      if (links || text !== "") expect(text, where).toBe(TEXT[owner]);
    }
    expect(leaf.lost, where).toEqual([]);
    expect(leaf.made[other], where).toEqual([]);
    expect(["EEXIST", "ENOENT"], where).toContain(leaf.refused[other]);
    expect(leaf.left, where).toEqual([MARKER]);
    expect(leaf.marker, where).toBe(TEXT[owner]);
    expect(leaf.made[owner], where).toHaveLength(1);
    const key = `${owner === 0 ? "a" : "b"} owns, the other ${leaf.refused[other] ?? ""}${leaf.seen.includes("") ? ", marker seen empty" : ""}`;
    classes.set(key, (classes.get(key) ?? 0) + 1);
  }
  return classes;
};

describe("two runs at once into one folder", () => {
  it(
    "with hard links: every interleaving has one owner, whose text alone a marker holds, never empty",
    () => {
      const all = leaves(undefined);
      const classes = law(all, true);
      expect(all).toHaveLength(WITH_LINKS);
      // ENOENT: the other's sweep took this run's part between its create and its link; never a marker seen empty.
      expect(Object.fromEntries(classes)).toEqual({
        "a owns, the other EEXIST": 89,
        "a owns, the other ENOENT": 65,
        "b owns, the other EEXIST": 89,
        "b owns, the other ENOENT": 65,
      });
    },
    fixedTime(WITH_LINKS * LEAF_MS),
  );

  it(
    "without hard links (the marker made in place): every interleaving has one owner; a marker is empty or its text",
    () => {
      const all = leaves(noLinks);
      const classes = law(all, false);
      expect(all).toHaveLength(WITHOUT_LINKS);
      // Each owner's marker is seen empty between its in-place create and its write, holding no other run's text.
      expect(Object.fromEntries(classes)).toEqual({
        "a owns, the other EEXIST, marker seen empty": 1621,
        "b owns, the other EEXIST, marker seen empty": 1621,
      });
    },
    fixedTime(WITHOUT_LINKS * LEAF_MS),
  );

  it("both are refused only above the marker steps: a refused run's undo removes the folder before the other creates its part", () => {
    const dir = join(tempDir("keel-race-"), "shop");
    mkdirSync(dir);
    const a = markerSteps(dir, TOKEN[0] ?? "", TEXT[0] ?? "", []);
    const b = markerSteps(dir, TOKEN[1] ?? "", TEXT[1] ?? "", []);
    const go = (run: Generator<string, void, void>, n: number): string | undefined => {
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
