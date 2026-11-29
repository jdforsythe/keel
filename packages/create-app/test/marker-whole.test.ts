// k.create-folder Folder: `.keel-create` exists whole or not at all. Its text is written to the run's own
// `.keel-create.<token>.part`, which then gets the marker's name as a second link (refused where a marker exists) and is
// unlinked; every part file is removed by the next run. Law, checked at every boundary between two
// calls into the file system, in a new folder and an existing one: a SIGKILL there leaves the folder in one of three states (nothing of the run, the `.part` alone, a whole marker
// listing every entry the run made), and from each, the spec's way back (none, none, the sweep) then a second run
// writes the project and leaves no `.part`.
import { spawnSync } from "node:child_process";
import {
  existsSync,
  linkSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  rmdirSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { MARKER, MARKER_PART, partName } from "@keel/scaffold/create";
import { fixedTime, testTime } from "@keel/tooling/test-time";
import { tempDir } from "@keel/tooling/test-tmp";
import { describe, expect, it } from "vitest";
import type { Process } from "../src/Process.ts";
import { run } from "../src/run.ts";
import { writePlan } from "../src/writePlan.ts";

const BIN = fileURLToPath(new URL("../src/bin.ts", import.meta.url));
const CHILD = fileURLToPath(new URL("./killAt.ts", import.meta.url));
const ENV = { PATH: process.env.PATH ?? "", npm_config_user_agent: "pnpm/9.12.0 node/v24.0.0" };
/** Whether `name` is a part file's name, `.keel-create.<token>.part`. */
const isPart = (name: string): boolean => MARKER_PART.test(name);
/** A part name another run (or a killed one) could have left. */
const OTHER = ".keel-create.00000000000000ff.part";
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
/** One child's start, import and run: some 60 to 80 ms here and in a 2-CPU Linux container. */
const CHILD_MS = fixedTime(30_000);
/**
 * A kill-point case: some 46 children (a full run and some 22 kill points, in each of two folders), each with a tree
 * read and a second run in process; about 3 s here and in a 2-CPU Linux container, so 60 s holds a child of 1.3 s.
 */
const KILL_CASE_MS = fixedTime(60_000);
const killAt = (shop: string, at: number, mode = "") =>
  spawnSync(process.execPath, [CHILD, shop, String(at), JSON.stringify(FILES), mode], {
    encoding: "utf8",
    env: ENV,
    timeout: CHILD_MS,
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

  it("removes every part file it finds with no marker, whoever made it, writes the plan and leaves none", async () => {
    const shop = prepare(true);
    writeFileSync(join(shop, OTHER), "a/");
    writeFileSync(join(shop, ".keel-create.0123456789abcdef.part"), "");
    const r = await writePlan(shop, new Map(FILES));
    expect(r).toEqual({ ok: true });
    const after = tree(shop);
    expect([...after.keys()].filter(isPart)).toEqual([]);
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
        // The run's own calls: the loader's reads while the child imports are no boundary of the run (killAt.ts).
        expect(calls.fresh).toBeLessThan(60);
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
                expect(isPart(listed[0] ?? ""), where).toBe(true);
                for (const [p] of FILES) expect(listed, where).toContain(p);
                for (const p of made) if (p !== MARKER) expect(listed, where).toContain(p);
              }
              sweep(shop);
              expect(tree(shop), where).toEqual(before);
            } else if (made.some(isPart)) {
              seen.add("part");
              expect(made, where).toHaveLength(1);
            } else {
              seen.add("nothing");
              expect(made, where).toEqual([]);
            }
            const again = await writePlan(shop, new Map(FILES));
            expect(again, where).toEqual({ ok: true });
            const after = tree(shop);
            expect(
              [...after.keys()].filter((p) => isPart(p) || p === MARKER),
              where,
            ).toEqual([]);
            for (const [p, text] of FILES) expect(after.get(p), where).toBe(text);
          }
        expect([...seen].sort()).toEqual(
          mode === "" ? ["marker", "nothing", "part"] : ["empty marker", "marker", "nothing", "part"],
        );
      },
      KILL_CASE_MS,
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
      expect(isPart(first?.split("\n")[0] ?? "")).toBe(true);
      for (const [p] of FILES) expect(first?.split("\n")).toContain(p);
      const after = tree(shop);
      expect([...after.keys()].filter((p) => isPart(p) || p === MARKER)).toEqual([]);
      for (const [p, text] of FILES) expect(after.get(p)).toBe(text);
      for (const [p, text] of before) expect(after.get(p)).toBe(text);
    });

  it("where the link fails otherwise (EIO), is E1365 at the marker and leaves the folder as it was", async () => {
    const shop = prepare(true);
    const before = tree(shop);
    expect(await writePlan(shop, new Map(FILES), { link: fails("EIO") })).toEqual({ failed: MARKER, reason: "EIO" });
    expect(tree(shop)).toEqual(before);
  });

  it("with --existing, removes a user's own file of a part name (the names are the tool's) and writes the project", async () => {
    const cwd = tempDir("keel-whole-");
    writeFileSync(join(cwd, "notes.txt"), "keep\n");
    writeFileSync(join(cwd, OTHER), "my own notes\n");
    const r = await run(proc(cwd, [".", "--name", "shop", "--existing", "--format=json"]));
    expect(r.code, r.stdout).toBe(0);
    expect(readdirSync(cwd).filter(isPart)).toEqual([]);
    expect(readFileSync(join(cwd, "notes.txt"), "utf8")).toBe("keep\n");
  });

  it("refuses a part name that is a folder before any write: E1360, and with --existing E1361 naming it", async () => {
    for (const existing of [false, true]) {
      const cwd = tempDir("keel-whole-");
      mkdirSync(join(cwd, OTHER));
      writeFileSync(join(cwd, OTHER, "x.txt"), "x\n");
      const before = tree(cwd);
      const r = await run(proc(cwd, [".", "--name", "shop", ...(existing ? ["--existing"] : []), "--format=json"]));
      expect(r.code, r.stdout).toBe(1);
      expect(r.stdout).toContain(existing ? "E1361" : "E1360");
      expect(r.stdout).toContain(`${OTHER}/`);
      expect(tree(cwd)).toEqual(before);
    }
  });

  it("refuses a part name that is a symbolic link, to a file or to nothing, before any write: E1360, and with --existing E1361 naming it", async () => {
    for (const existing of [false, true])
      for (const to of ["target.txt", "missing.txt"]) {
        const base = tempDir("keel-whole-");
        const cwd = join(base, "shop");
        mkdirSync(cwd);
        if (existing) writeFileSync(join(cwd, "notes.txt"), "keep\n");
        writeFileSync(join(base, "target.txt"), "outside the folder\n");
        symlinkSync(join(base, to), join(cwd, OTHER));
        const before = readdirSync(cwd).sort();
        const r = await run(proc(cwd, [".", "--name", "shop", ...(existing ? ["--existing"] : []), "--format=json"]));
        const where = `existing ${existing}, a link to ${to}`;
        expect(r.code, `${where}: ${r.stdout}`).toBe(1);
        expect(r.stdout, where).toContain(existing ? "E1361" : "E1360");
        expect(r.stdout, where).toContain(OTHER);
        expect(r.stdout, where).not.toContain("E1357");
        expect(readdirSync(cwd).sort(), where).toEqual(before);
        expect(readFileSync(join(base, "target.txt"), "utf8"), where).toBe("outside the folder\n");
      }
  });

  it("another run's marker mid-claim (a `.keel-create` with a second link, its part) met at the judgement is E1365 at the marker, not E1357; its marker is kept", async () => {
    const shop = prepare(true);
    writeFileSync(join(shop, OTHER), "another run's listing\n");
    linkSync(join(shop, OTHER), join(shop, MARKER));
    const r = await writePlan(shop, new Map(FILES));
    expect(r).toEqual({ failed: MARKER, reason: "EEXIST" });
    expect(readFileSync(join(shop, MARKER), "utf8")).toBe("another run's listing\n");
    // The sweep removed the other's part, a second name of its marker; this run left nothing of its own.
    expect(readdirSync(shop).sort()).toEqual([MARKER, "notes.txt", "public"]);
  });

  it("`.keel-create.part` is no name of the tool's: E1360 without --existing, and with it left as it is", async () => {
    const cwd = tempDir("keel-whole-");
    writeFileSync(join(cwd, ".keel-create.part"), "mine\n");
    const r = await run(proc(cwd, [".", "--name", "shop", "--format=json"]));
    expect(r.code, r.stdout).toBe(1);
    expect(r.stdout).toContain("E1360");
    const e = await run(proc(cwd, [".", "--name", "shop", "--existing", "--format=json"]));
    expect(e.code, e.stdout).toBe(0);
    expect(readFileSync(join(cwd, ".keel-create.part"), "utf8")).toBe("mine\n");
  });

  it("the marker's first line is the run's own part name, `.keel-create.<token>.part`, its token drawn per run", async () => {
    const firsts: string[] = [];
    for (const seams of [{}, {}, { token: () => "00000000000000aa" }]) {
      const shop = prepare(false);
      let first = "";
      const r = await writePlan(shop, new Map(FILES), {
        ...seams,
        written: () => {
          if (first === "") first = readFileSync(join(shop, MARKER), "utf8").split("\n")[0] ?? "";
        },
      });
      expect(r).toEqual({ ok: true });
      expect(first).toMatch(/^\.keel-create\.[0-9a-f]{16}\.part$/);
      firsts.push(first);
    }
    expect(firsts[0]).not.toBe(firsts[1]);
    expect(firsts[2]).toBe(".keel-create.00000000000000aa.part");
  });

  it("an undo after a signal removes the marker it made and leaves a part file another run made", async () => {
    const shop = prepare(true);
    let signal: "SIGTERM" | undefined;
    const r = await writePlan(shop, new Map(FILES), {
      written: () => {
        writeFileSync(join(shop, OTHER), "another run\n");
        signal = "SIGTERM";
      },
      stopped: () => signal,
    });
    expect(r).toEqual({ stopped: "SIGTERM" });
    expect(existsSync(join(shop, MARKER))).toBe(false);
    expect(readFileSync(join(shop, OTHER), "utf8")).toBe("another run\n");
  });
  it("a run that claims `.keel-create` after another run finished is refused by its judgement before any file: its marker and part removed, the folder as the other left it", async () => {
    const shop = prepare(true);
    const other: readonly (readonly [string, string])[] = [
      ["e.txt", "the other's\n"],
      ["z.txt", "the other's\n"],
    ];
    const start = tree(shop);
    // The judgement at the start, again: anything new beside the marker and part files refuses.
    const judge = (): string | undefined =>
      [...tree(shop).keys()].some((p) => !start.has(p) && p !== MARKER && !isPart(p)) ? "E1360" : undefined;
    const wrote: string[] = [];
    const r = await writePlan(shop, new Map(FILES), {
      judge,
      written: (p) => wrote.push(p),
      // The other run writes its project and removes its marker between this run's listing and its claim.
      link: (from, to) => {
        for (const [p, text] of other) writeFileSync(join(shop, p), text);
        linkSync(from, to);
      },
    });
    expect(r).toEqual({ judged: "E1360" });
    expect(wrote).toEqual([]);
    expect(tree(shop)).toEqual(new Map([...start, ...other]));
  });

  for (const existing of [false, true])
    it(`through the bin, the late claimer's code is the start's judgement: ${existing ? "E1361 naming package.json with --existing" : "E1360"}`, async () => {
      const cwd = tempDir("keel-whole-");
      if (existing) writeFileSync(join(cwd, "notes.txt"), "keep\n");
      const r = await run(proc(cwd, [".", "--name", "shop", ...(existing ? ["--existing"] : []), "--format=json"]), {
        link: (from, to) => {
          writeFileSync(join(cwd, "package.json"), "{}\n");
          linkSync(from, to);
        },
      });
      expect(r.code, r.stdout).toBe(1);
      expect(r.stdout).toContain(existing ? "E1361" : "E1360");
      expect(r.stdout).toContain("package.json");
      expect(readdirSync(cwd).sort()).toEqual(existing ? ["notes.txt", "package.json"] : ["package.json"]);
    });

  it("a marker ends in an empty line once its run judged the folder; E1366 then says to remove what it lists, and otherwise to remove it alone", async () => {
    for (const judged of [true, false]) {
      const cwd = tempDir("keel-whole-");
      writeFileSync(join(cwd, "package.json"), "{}\n");
      writeFileSync(join(cwd, MARKER), `${partName("0123456789abcdef")}\npackage.json\n${judged ? "\n" : ""}`);
      const r = await run(proc(cwd, [".", "--name", "shop", "--format=json"]));
      expect(r.code, r.stdout).toBe(1);
      expect(r.stdout).toContain("E1366");
      expect(r.stdout).toContain(
        judged ? "remove what it lists, then it" : "before its files; once none runs, remove it alone",
      );
      if (judged) expect(r.stdout).not.toContain("remove it alone");
      else expect(r.stdout).not.toContain("remove what it lists");
    }
    const shop = prepare(false);
    let marker = "";
    const r = await writePlan(shop, new Map(FILES), {
      written: () => {
        if (marker === "") marker = readFileSync(join(shop, MARKER), "utf8");
      },
    });
    expect(r).toEqual({ ok: true });
    expect(marker.endsWith("\n\n")).toBe(true);
  });

  it("a folder made by another between the check and the making is judged as one that existed: a part name that is a folder is `{ notFile }`, a link out `{ linked }`", async () => {
    const base = tempDir("keel-whole-");
    const shop = join(base, "shop");
    let once = false;
    const plant = (make: () => void) => (): undefined => {
      if (!once) {
        once = true;
        mkdirSync(shop);
        make();
      }
      return undefined;
    };
    expect(await writePlan(shop, new Map(FILES), { stopped: plant(() => mkdirSync(join(shop, OTHER))) })).toEqual({
      notFile: OTHER,
    });
    rmSync(shop, { recursive: true });
    once = false;
    mkdirSync(join(base, "outside"));
    expect(
      await writePlan(shop, new Map(FILES), {
        stopped: plant(() => symlinkSync(join(base, "outside"), join(shop, "a"))),
      }),
    ).toEqual({ linked: "a/b/c.txt" });
    expect(readdirSync(join(base, "outside"))).toEqual([]);
  });
  it("a `.keel-create` that is a folder is no marker: E1360, and with --existing E1365 at the run's link; the folder is left as it was", async () => {
    for (const existing of [false, true]) {
      const cwd = tempDir("keel-whole-");
      mkdirSync(join(cwd, MARKER));
      const r = await run(proc(cwd, [".", "--name", "shop", ...(existing ? ["--existing"] : []), "--format=json"]));
      expect(r.code, r.stdout).toBe(1);
      expect(r.stdout).toContain(existing ? "E1365" : "E1360");
      expect(r.stdout).not.toContain("E1366");
      expect(readdirSync(cwd)).toEqual([MARKER]);
      expect(readdirSync(join(cwd, MARKER))).toEqual([]);
    }
  });
});
