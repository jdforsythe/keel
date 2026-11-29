// k.create-folder Folder: two runs at once into one folder. Law, over every interleaving of two runs' marker steps
// (each file-system call of `markerSteps`: remove, create, write, link, compare, own, unlink; and in place, where the
// volume has no hard links), on a folder that holds nothing: at most one run owns `.keel-create`, the other is refused;
// a `.keel-create` with text, at any moment, holds the text of the run that owns it at the end; a refused run puts
// nothing in `made` and leaves the owner's marker; at the end the folder holds the owner's marker alone, or nothing.
import { existsSync, lstatSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { MARKER, MARKER_PART } from "@keel/scaffold/create";
import { fixedTime } from "@keel/tooling/test-time";
import { tempDir } from "@keel/tooling/test-tmp";
import { describe, expect, it } from "vitest";
import { markerSteps } from "../src/markerSteps.ts";

const TEXT = ["A\n", "B\n"];
// The interleavings each volume has, the counts docs/rfc/0260-whole-marker.md cites.
const WITH_LINKS = 614;
const WITHOUT_LINKS = 2200;
// Each leaf is replayed from a new folder once per prefix of its order: about 5 ms a leaf here at a load of 20, so
// 50 ms a leaf bounds the file-system work with a margin of ten.
const LEAF_MS = 50;
const noLinks = (): void => {
  throw Object.assign(new Error("no hard links here"), { code: "ENOTSUP" });
};

type Leaf = {
  readonly order: string;
  readonly refused: readonly (string | undefined)[];
  readonly seen: readonly string[];
  /** At each moment the marker is seen empty: the folder's entries, and whether `.keel-create.part` is the marker's file. */
  readonly empty: readonly string[];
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
  const runs = [0, 1].map((i) =>
    markerSteps(join(dir, MARKER_PART), join(dir, MARKER), TEXT[i] ?? "", made[i] ?? [], link),
  );
  const refused: (string | undefined)[] = [undefined, undefined];
  const done = [false, false];
  const seen: string[] = [];
  const empty: string[] = [];
  const ino = (name: string): number | undefined => lstatSync(join(dir, name), { throwIfNoEntry: false })?.ino;
  const step = (i: number): void => {
    const run = runs[i];
    if (run === undefined || done[i] === true) return;
    try {
      if (run.next().done === true) done[i] = true;
    } catch (e) {
      done[i] = true;
      refused[i] = e instanceof Error && "code" in e && typeof e.code === "string" ? e.code : "an error";
    }
    if (!existsSync(join(dir, MARKER))) return;
    const text = readFileSync(join(dir, MARKER), "utf8");
    seen.push(text);
    if (text === "")
      empty.push(`${readdirSync(dir).sort().join(" ")}${ino(MARKER) === ino(MARKER_PART) ? ", one file" : ""}`);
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
    empty,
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

const law = (all: readonly Leaf[]): Map<string, number> => {
  const classes = new Map<string, number>();
  for (const leaf of all) {
    const where = `order ${leaf.order}: ${JSON.stringify(leaf)}`;
    const owners = [0, 1].filter((i) => leaf.refused[i] === undefined);
    expect(owners.length, where).toBeLessThanOrEqual(1);
    const [owner] = owners;
    for (const text of leaf.seen) if (text !== "") expect(text, where).toBe(TEXT[owner ?? -1]);
    for (const i of [0, 1])
      if (i !== owner) {
        expect(leaf.made[i], where).toEqual([]);
        expect(leaf.refused[i], where).toBeDefined();
      }
    if (owner === undefined) expect(leaf.left, where).toEqual([]);
    else {
      expect(leaf.left, where).toEqual([MARKER]);
      expect(leaf.marker, where).toBe(TEXT[owner]);
      expect(leaf.made[owner], where).toHaveLength(1);
    }
    const key = `${owner === undefined ? "both refused" : `${owner === 0 ? "a" : "b"} owns`}${leaf.seen.includes("") ? ", marker seen empty" : ""}`;
    classes.set(key, (classes.get(key) ?? 0) + 1);
  }
  return classes;
};

describe("two runs at once into one folder", () => {
  it(
    "with hard links: every interleaving leaves at most one owner, whose text alone a marker holds",
    () => {
      const all = leaves(undefined);
      const classes = law(all);
      // An empty marker is seen only where A links B's file before B's write: the folder then holds that one file
      // under both names and nothing else, the state a kill there leaves (k.create-folder, the kill clause).
      for (const leaf of all)
        for (const at of leaf.empty) expect(at, leaf.order).toBe(`${MARKER} ${MARKER_PART}, one file`);
      expect(all).toHaveLength(WITH_LINKS);
      expect(Object.fromEntries(classes)).toEqual({
        "a owns": 244,
        "b owns": 244,
        "a owns, marker seen empty": 63,
        "b owns, marker seen empty": 63,
      });
    },
    fixedTime(WITH_LINKS * LEAF_MS),
  );

  it(
    "without hard links (the marker made in place): every interleaving leaves at most one owner",
    () => {
      const all = leaves(noLinks);
      const classes = law(all);
      expect(all).toHaveLength(WITHOUT_LINKS);
      expect(Object.fromEntries(classes)).toEqual({
        "a owns, marker seen empty": 1100,
        "b owns, marker seen empty": 1100,
      });
    },
    fixedTime(WITHOUT_LINKS * LEAF_MS),
  );
});
