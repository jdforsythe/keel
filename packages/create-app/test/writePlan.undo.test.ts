// k.create-folder Folder: `writePlan` writes the plan's files in path order and tells `written` each file, never the
// marker; a write refused part way, or a stop between two writes, removes every file and folder the run made, the
// folders above the folder too, and keeps a folder something else wrote into.
import { existsSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { MARKER } from "@keel/scaffold/create";
import { tempDir } from "@keel/tooling/test-tmp";
import { describe, expect, it } from "vitest";
import { writePlan } from "../src/writePlan.ts";

const walk = (dir: string, rel = ""): string[] =>
  existsSync(join(dir, rel))
    ? readdirSync(join(dir, rel))
        .sort()
        .flatMap((n) => {
          const p = rel === "" ? n : `${rel}/${n}`;
          return statSync(join(dir, p)).isDirectory() ? [`${p}/`, ...walk(dir, p)] : [p];
        })
    : [];
/** A plan given out of path order, with files in folders two deep. */
const FILES: readonly (readonly [string, string])[] = [
  ["z.txt", "z"],
  ["deep/er/b.txt", "b"],
  ["a.txt", "a"],
  ["deep/c.txt", "c"],
];

describe("writePlan", () => {
  it("writes the files in path order and tells `written` each one, never the marker", async () => {
    const base = tempDir("keel-writeplan-");
    const shop = join(base, "shop");
    const told: string[] = [];
    const r = await writePlan(shop, new Map(FILES), { written: (p) => void told.push(p) });
    expect(r).toEqual({ ok: true });
    expect(told).toEqual(["a.txt", "deep/c.txt", "deep/er/b.txt", "z.txt"]);
    expect(walk(shop)).toEqual(["a.txt", "deep/", "deep/c.txt", "deep/er/", "deep/er/b.txt", "z.txt"]);
  });

  it("a stop between two writes removes the files, the folders inside, the marker and the folders above that the run made", async () => {
    const base = tempDir("keel-writeplan-");
    const shop = join(base, "x", "y", "shop");
    const told: string[] = [];
    const r = await writePlan(shop, new Map(FILES), {
      written: (p) => void told.push(p),
      stopped: () => (told.length === 3 ? "SIGINT" : undefined),
    });
    expect(r).toEqual({ stopped: "SIGINT" });
    expect(told).toHaveLength(3);
    expect(readdirSync(base)).toEqual([]);
  });

  it("a write refused part way removes what the run made and keeps the folder another writer put a file in", async () => {
    const base = tempDir("keel-writeplan-");
    const shop = join(base, "x", "shop");
    const r = await writePlan(shop, new Map(FILES), {
      // Another writer makes the plan's last file before the run reaches it: its create is refused (EEXIST).
      written: (p) => {
        if (p === "deep/er/b.txt") writeFileSync(join(shop, "z.txt"), "theirs");
      },
    });
    expect(r).toEqual({ failed: "z.txt", reason: "EEXIST" });
    expect(walk(base)).toEqual(["x/", "x/shop/", "x/shop/z.txt"]);
    expect(existsSync(join(shop, MARKER))).toBe(false);
  });

  it("a judgement that refuses after the claim removes the marker and the folders the run made", async () => {
    const base = tempDir("keel-writeplan-");
    const shop = join(base, "x", "shop");
    const r = await writePlan(shop, new Map(FILES), { judge: () => "E1360" });
    expect(r).toEqual({ judged: "E1360" });
    expect(readdirSync(base)).toEqual([]);
  });
});
