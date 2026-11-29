// k.create-folder Folder: `.keel-create` exists whole or not at all. Its text is written to
// `.keel-create.part`, which then gets the marker's name as a second link (refused where a marker exists) and is
// unlinked; a `.keel-create.part` with no marker is removed by the next run. Law, checked at every boundary between two
// calls into the file system, in a new folder and an existing one: a SIGKILL there leaves the folder in one of three states (nothing of the run, the `.part` alone, a whole marker
// listing every entry the run made), and from each, the spec's way back (none, none, the sweep) then a second run
// writes the project and leaves no `.part`.
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, rmdirSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { MARKER, MARKER_PART } from "@keel/scaffold/create";
import { testTime } from "@keel/tooling/test-time";
import { tempDir } from "@keel/tooling/test-tmp";
import { describe, expect, it } from "vitest";
import type { Process } from "../src/Process.ts";
import { run } from "../src/run.ts";
import { writePlan } from "../src/writePlan.ts";

const BIN = fileURLToPath(new URL("../src/bin.ts", import.meta.url));
const CHILD = fileURLToPath(new URL("./killAt.ts", import.meta.url));
const ENV = { PATH: process.env.PATH ?? "", npm_config_user_agent: "pnpm/9.12.0 node/v24.0.0" };
const FILES: readonly (readonly [string, string])[] = [
  ["a/b/c.txt", "c\n"],
  ["a/d.txt", "d\n"],
  ["e.txt", "e\n"],
  ["public/m.svg", "<svg/>\n"],
];

/** Every entry under `dir`, a folder `/`-ended, with each file's text. */
const tree = (dir: string, rel = ""): Map<string, string> => {
  const out = new Map<string, string>();
  if (!existsSync(join(dir, rel))) return out;
  for (const n of readdirSync(join(dir, rel)).sort()) {
    const p = rel === "" ? n : `${rel}/${n}`;
    if (statSync(join(dir, p)).isDirectory()) {
      out.set(`${p}/`, "");
      for (const [k, v] of tree(dir, p)) out.set(k, v);
    } else out.set(p, readFileSync(join(dir, p), "utf8"));
  }
  return out;
};
/** E1366's fix: each listed path that exists, in order (`rm` a file, `rmdir` a folder), then the marker. */
const sweep = (dir: string): void => {
  for (const line of readFileSync(join(dir, MARKER), "utf8").split("\n")) {
    if (line === "" || !existsSync(join(dir, line))) continue;
    if (line.endsWith("/")) rmdirSync(join(dir, line));
    else rmSync(join(dir, line));
  }
  rmSync(join(dir, MARKER));
};
/** A folder for the run: absent (a new folder), or holding a file and an empty `public/`. */
const prepare = (existing: boolean): string => {
  const shop = join(tempDir("keel-whole-"), "shop");
  if (existing) {
    mkdirSync(join(shop, "public"), { recursive: true });
    writeFileSync(join(shop, "notes.txt"), "keep\n");
  }
  return shop;
};
const fails = (code: string) => (): void => {
  throw Object.assign(new Error(`link: ${code}`), { code });
};
const proc = (cwd: string, argv: string[]): Process => ({
  argv,
  cwd,
  nodeVersion: "24.0.0",
  tty: false,
  env: { npm_config_user_agent: "pnpm/9.12.0 node/v24.0.0" },
});
const killAt = (shop: string, at: number, mode = "") =>
  spawnSync(process.execPath, [CHILD, shop, String(at), JSON.stringify(FILES), mode], {
    encoding: "utf8",
    env: ENV,
    timeout: testTime(30_000),
  });

describe("writePlan's marker is whole or absent", () => {
  it("a marker write that fails (a file size limit of 0, EFBIG) is E1365 and leaves no `.keel-create`", () => {
    const cwd = tempDir("keel-whole-");
    const r = spawnSync("/bin/sh", ["-c", 'ulimit -f 0; exec "$0" "$@"', process.execPath, BIN, "shop"], {
      cwd,
      encoding: "utf8",
      env: ENV,
      timeout: testTime(30_000),
    });
    expect(r.status, r.stdout + r.stderr).toBe(1);
    expect(r.stdout + r.stderr).toContain("E1365");
    expect(existsSync(join(cwd, "shop", MARKER))).toBe(false);
    expect(existsSync(join(cwd, "shop", MARKER_PART))).toBe(false);
    expect(existsSync(join(cwd, "shop"))).toBe(false);
  });

  it("refuses a marker that exists when the run makes its own: EEXIST, the marker unchanged, nothing written", async () => {
    const shop = prepare(true);
    writeFileSync(join(shop, MARKER), "other\n");
    const before = tree(shop);
    const r = await writePlan(shop, new Map(FILES));
    expect(r).toEqual({ failed: MARKER, reason: "EEXIST" });
    expect(tree(shop)).toEqual(before);
  });

  it("removes a `.keel-create.part` it finds with no marker, writes the plan and leaves neither", async () => {
    const shop = prepare(true);
    writeFileSync(join(shop, MARKER_PART), "a/");
    const r = await writePlan(shop, new Map(FILES));
    expect(r).toEqual({ ok: true });
    const after = tree(shop);
    expect(after.has(MARKER_PART)).toBe(false);
    expect(after.has(MARKER)).toBe(false);
    for (const [p, text] of FILES) expect(after.get(p)).toBe(text);
  });

  for (const mode of ["", "nolink"])
    it(
      `${mode === "" ? "with hard links" : "without hard links (the marker made in place)"}: a kill before any file-system call leaves nothing, the \`.part\` alone, or a marker; each way back then a second run gives the project`,
      async () => {
        const full = (existing: boolean): number => {
          const r = killAt(prepare(existing), -1, mode);
          expect(r.status, r.stderr).toBe(0);
          const done: unknown = JSON.parse(r.stdout);
          const calls = typeof done === "object" && done !== null ? Reflect.get(done, "calls") : undefined;
          return typeof calls === "number" ? calls : 0;
        };
        const calls = { fresh: full(false), existing: full(true) };
        expect(calls.fresh).toBeGreaterThan(5);
        const seen = new Set<string>();
        for (const existing of [false, true])
          for (let at = 0; at < (existing ? calls.existing : calls.fresh); at++) {
            const shop = prepare(existing);
            const before = tree(shop);
            const r = killAt(shop, at, mode);
            const where = `${existing ? "existing" : "new"} folder, kill before call ${at}`;
            expect(r.signal, `${where}: ${r.stderr}`).toBe("SIGKILL");
            const made = [...tree(shop).keys()].filter((p) => !before.has(p));
            if (existsSync(join(shop, MARKER))) {
              const listed = readFileSync(join(shop, MARKER), "utf8").split("\n");
              if (listed.join("") === "") {
                // Only where the volume has no hard links: a kill between creating the marker and writing it.
                expect(mode, where).toBe("nolink");
                seen.add("empty marker");
                expect(made, where).toEqual([MARKER]);
              } else {
                seen.add("marker");
                expect(listed[0], where).toBe(MARKER_PART);
                for (const [p] of FILES) expect(listed, where).toContain(p);
                for (const p of made) if (p !== MARKER) expect(listed, where).toContain(p);
              }
              sweep(shop);
              expect(tree(shop), where).toEqual(before);
            } else if (made.includes(MARKER_PART)) {
              seen.add("part");
              expect(made, where).toEqual([MARKER_PART]);
            } else {
              seen.add("nothing");
              expect(made, where).toEqual([]);
            }
            const again = await writePlan(shop, new Map(FILES));
            expect(again, where).toEqual({ ok: true });
            const after = tree(shop);
            expect(after.has(MARKER_PART) || after.has(MARKER), where).toBe(false);
            for (const [p, text] of FILES) expect(after.get(p), where).toBe(text);
          }
        expect([...seen].sort()).toEqual(
          mode === "" ? ["marker", "nothing", "part"] : ["empty marker", "marker", "nothing", "part"],
        );
      },
      testTime(120_000),
    );

  for (const code of ["ENOTSUP", "EPERM", "EXDEV"])
    it(`where the link fails with ${code} (no hard links), writes the marker in place, whole, then the plan`, async () => {
      const shop = prepare(true);
      const before = tree(shop);
      const markers: string[] = [];
      const r = await writePlan(shop, new Map(FILES), {
        link: fails(code),
        written: () => markers.push(readFileSync(join(shop, MARKER), "utf8")),
      });
      expect(r).toEqual({ ok: true });
      const [first] = markers;
      expect(first?.split("\n")[0]).toBe(MARKER_PART);
      for (const [p] of FILES) expect(first?.split("\n")).toContain(p);
      const after = tree(shop);
      expect(after.has(MARKER_PART) || after.has(MARKER)).toBe(false);
      for (const [p, text] of FILES) expect(after.get(p)).toBe(text);
      for (const [p, text] of before) expect(after.get(p)).toBe(text);
    });

  it("where the link fails otherwise (EIO), is E1365 at the marker and leaves the folder as it was", async () => {
    const shop = prepare(true);
    const before = tree(shop);
    expect(await writePlan(shop, new Map(FILES), { link: fails("EIO") })).toEqual({ failed: MARKER, reason: "EIO" });
    expect(tree(shop)).toEqual(before);
  });

  it("with --existing, removes a user's own `.keel-create.part` (the name is the tool's) and writes the project", async () => {
    const cwd = tempDir("keel-whole-");
    writeFileSync(join(cwd, "notes.txt"), "keep\n");
    writeFileSync(join(cwd, MARKER_PART), "my own notes\n");
    const r = await run(proc(cwd, [".", "--name", "shop", "--existing", "--format=json"]));
    expect(r.code, r.stdout).toBe(0);
    expect(existsSync(join(cwd, MARKER_PART))).toBe(false);
    expect(readFileSync(join(cwd, "notes.txt"), "utf8")).toBe("keep\n");
  });

  it("refuses a `.keel-create.part` that is a folder before any write: E1360, and with --existing E1361 naming it", async () => {
    for (const existing of [false, true]) {
      const cwd = tempDir("keel-whole-");
      mkdirSync(join(cwd, MARKER_PART));
      writeFileSync(join(cwd, MARKER_PART, "x.txt"), "x\n");
      const before = tree(cwd);
      const r = await run(proc(cwd, [".", "--name", "shop", ...(existing ? ["--existing"] : []), "--format=json"]));
      expect(r.code, r.stdout).toBe(1);
      expect(r.stdout).toContain(existing ? "E1361" : "E1360");
      expect(r.stdout).toContain(`${MARKER_PART}/`);
      expect(tree(cwd)).toEqual(before);
    }
  });

  it("an undo after a signal removes the marker it made and leaves a `.keel-create.part` another run made", async () => {
    const shop = prepare(true);
    let signal: "SIGTERM" | undefined;
    const r = await writePlan(shop, new Map(FILES), {
      written: () => {
        writeFileSync(join(shop, MARKER_PART), "another run\n");
        signal = "SIGTERM";
      },
      stopped: () => signal,
    });
    expect(r).toEqual({ stopped: "SIGTERM" });
    expect(existsSync(join(shop, MARKER))).toBe(false);
    expect(readFileSync(join(shop, MARKER_PART), "utf8")).toBe("another run\n");
  });
});
