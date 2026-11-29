// The `create-app` bin as a child process (see create-bin-support.ts). Seed 1337 (the property over project names and folders; every other case an example).
// Spec: k.create, clause "With standard input an open pipe that nothing writes and no terminal, `create-app shop` in an empty folder exits 0 and writes `shop/`."
// Spec: k.create, clause "`create-app` with no argument, in an empty folder `shop`, writes the project into it, named `shop`."
// Spec: k.create, clause "The default project's files are exactly the `client` row, with one `.claude/skills/<name>/SKILL.md` per skill `keel docs` lists."
// Spec: k.create, clause "`--adapter static` writes the same paths with `adapter: \"static\"` in `topology.ts`; `--adapter node` adds exactly `modules/app/loadHome.server.ts`, `deploy/web/Dockerfile` and `deploy/compose.yaml`."
// Spec: k.create, clause "For each adapter the tree equals, byte for byte, the one `keel scaffold project` writes with that adapter from a `@keel/cli` of create's version and the same `npm_config_user_agent`."
// Spec: k.create, clause "Every `@keel/*` entry of an app's `package.json` is create's version with no range, and `engines.node` is `>=22.15`."
// Spec: k.create, clause "A `client` or `static` project has no file named `*.server.ts`, no `deploy/` folder, and no file outside `AGENTS.md` and `.claude/` holding `KEEL_SECRET`, `createApp` or `identity`."
// Spec: k.create, clause "`--library @acme/charts` writes the `library` files at the folder's root with `.gitignore` and the agent files, and `package.json` names `@acme/charts`."
// Spec: k.create-folder, clause "In a folder holding `notes.txt`, `create-app` reports E1360, exits 1 and writes nothing; in one holding only `.git` and `.DS_Store` it writes the project."
// Spec: k.create-folder, clause "With `--existing`, a folder holding `README.md` gets the project and its `README.md` unchanged, and one holding `package.json` gets E1361 naming `package.json`, one also holding `tokens.ts` and `topology.ts` one E1361 whose `paths` are the three; nothing is written."
// Spec: k.create-folder, clause "Run by a user whom file modes bind (not root), with `--existing` and an empty read-only `public/`, `create-app` reports E1365 naming `public/keel-mark.svg` and leaves the folder as it was."
// Spec: k.create, clause "A folder `My Site` is E1352 whose message holds `--name my-site`; `--name vite` and `--library charts` are each E1352, nothing written."
// Spec: k.create, clause "With `npm_config_user_agent` `npm/10.9.0 node/v22.15.0`, `package.json` has `packageManager: \"npm@10.9.0\"`, the CI workflow runs `npm ci`, and the next records are `npm install` and `npx --no keel dev`, `check`, `test`, `build`."
// Spec: k.create, clause "Below a folder whose `pnpm-workspace.yaml` lists `apps/*`, `create-app apps/b` writes no `turbo.json`, CI workflow or `packageManager`, and prints `next pnpm install`; `create-app b` run in `apps/` there reports no W1364; `create-app tools/b` reports W1364 and writes the project."
// Spec: k.create, clause "With `node_modules/@keel/cli` at another version above the target, `create-app` reports E1363 naming both versions and writes nothing."
// Spec: k.create, clause "`--adapter node --library @a/b`, a second folder argument and `--nope` are each E1052, exit 2, nothing written."
// Spec: k.create-folder, clause "Run as `node --permission` with reads granted to its own package, the folder and its contents, and in each folder above the folder `package.json`, `pnpm-workspace.yaml`, `node_modules/@keel/cli/package.json` and `.git`; writes to the folder and its contents; no addon, child process or worker: `create-app shop` exits 0 and writes the project, for each kind and inside a workspace, and those flags refuse a write beside the folder and a child process; from Node 25 a connection too, and on every Node the bin's `@keel/*` reach names no process or network API (structure-lint S0019)."
// Spec: k.create, clause "In compact a run prints one `create <path>` line per file, then the `next` lines, then `ok create shop client <n> created`, with no ANSI escape; `--format=json` prints one record per line ending in `summary`; `--dry-run` prints `would create <path>` per file and `ok create --dry-run shop client <n> planned`, json records carry `\"dry-run\": true`, and nothing is written."
// Spec: k.create, clause "`@keel/create-app`'s `skills/<name>/SKILL.md` equal `keel docs <name>` of `@keel/cli` at the same version, byte for byte."
// Spec: k.create, clause "From the packed tarballs, in an empty folder, `client`, `static` and `node` each after its install pass `keel check`, `keel test` and `keel build`, `--library` passes `keel check`, `keel test`, `keel pack` and then `keel pack --frozen`, and in each `keel docs --sync` writes nothing."
// k.create-folder, Not done "It starts no process (no install, no `git init`), opens no connection, reads no environment value but `npm_config_user_agent`, `KEEL_AGENT` and `CI`, writes only inside the folder (and the folders above it that it makes), and reads outside it only its own package and, in each folder above it, `package.json`, `pnpm-workspace.yaml`, `node_modules/@keel/cli/package.json` (Workspace) and whether `.git` exists (for `git init -b main`)."
// Spec: k.create-folder, clause "A folder holding `.keel-create` is E1366 naming it, with or without `--existing`, whether or not it also holds a part file, its message saying to remove what it lists, then it, where `.keel-create` ends in an empty line, and to remove it alone otherwise; a `.keel-create` that is a folder is E1360, and with `--existing` E1365; a SIGTERM delivered after the first file is written leaves the folder as it was, exit 143."
// Spec: k.create-folder, clause "A folder holding only part files is not E1360: `create-app` exits 0, writes the project and leaves no part file; with `--existing`, in a folder holding files and a part file, whoever wrote it, the same. A part name that is a folder, or a symbolic link to a file or to nothing, is E1360, and with `--existing` E1361 naming it (`/`-ended for a folder); nothing is written. A file `.keel-create.part` is E1360, and with `--existing` it is left as it is."
// k.create-folder, Rules "E1360 the folder holds files (fix: name a new folder, or add `--existing`)"
// k.create-folder, Rules "E1361 `--existing` and a file the project writes exists (fix: move it aside, or use a new folder)"
// k.create, Rules "E1363 the workspace has `@keel/cli` at another version (fix: `pnpm create @keel/app@<that version>`)"
// k.create, Rules "W1364 the workspace's package globs leave the folder out (fix: add it to them)."
// k.create-folder, Rules "E1365 a write failed; this run's files are removed (fix by its cause: the folder's permission, disk space, or the path)"
// k.create-folder, Rules "E1366 the folder holds `.keel-create`, another run's, stopped or still running, which lists that run's paths, or none when empty (fix: make sure no `create-app` runs in the folder; then, where `.keel-create` ends in an empty line, remove each path it lists that exists, in order, then it; otherwise remove it alone, as that run wrote no file of its plan; the message says which)"
// k.create-folder, Rules "E1367 interrupted; this run's files are removed (fix: run it again)."
// ASSUMPTIONS and limits (spec silent or untestable, readings asserted):
// - "starts no process", "opens no connection": the spec states one seam, Node's permission model (the permission-model clause: no child process or worker granted). The
//   Node 25 network grant is not named in the spec, so no case withholds it separately; the same run is what a Node 25 permission run without `--allow-net` is. What else can be asserted is
//   asserted: no `node_modules`, no `.git`, no lockfile after a run, and nothing written beside the folder. "reads no environment value but ..." and "reads outside it only the files Workspace names" are untestable from outside (no seam names them).
// - The clause 22 text is cut across two files: the packed-tarball half is tooling/smoke/create.mjs (a smoke, it needs the packed kit). Here each kind is created beside a `node_modules` linked to the repo
//   (create's version and the cli's are both the repo's), then `keel check`, `keel test`, `keel build` (apps) and `keel docs --sync` run over it. For the library the clause runs `keel pack` and then `keel pack --frozen`, both exit 0 (k.library-pack:
//   `keel pack --frozen` is E1164 until `keel pack` writes the ledger).
// - E1365 needs a write that fails: the folder holds an empty `public/` with mode 0555 (a user that bypasses file modes, such as root, cannot fail it).
// - compact has no ANSI escape: the output holds no ESC (U+001B) character.
// - `create <path>` lines are sorted by plain string order of the path.
// - A part name is `.keel-create.<token>.part` with `<token>` 16 lower-case hex digits (PART_NAME); planted part names are drawn with seed 1337. A symbolic link at a part name
//   points outside the folder or at nothing; "nothing is written" compares every entry, a link by its target, a file by its bytes.
// - The marker's text is the spec's form: one path per line, each line ended by a newline; "ends in an empty line" is a text ending in "\n\n". E1366's message "saying to remove
//   what it lists, then it" holds those words; "to remove it alone" is a message that says "remove it" and names none of the paths the marker lists; the message "says which":
//   one form's words, not the other's.
// - A `.keel-create` that is a folder, or a symbolic link to one (Folder: "no marker"), is planted empty and holding a file; with `--existing` it is E1365 and nothing is written.
import {
  chmodSync,
  existsSync,
  lstatSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  readlinkSync,
  realpathSync,
  rmSync,
  rmdirSync,
  symlinkSync,
} from "node:fs";
import { dirname, join } from "node:path";
import fc from "fast-check";
import { afterAll, describe, expect, it } from "vitest";
import { testTime } from "@keel/tooling/test-time";
import {
  KEEL_BIN,
  NODE_EXTRA,
  PART_NAME,
  PNPM,
  REPO,
  SEED,
  cleanAll,
  clientSet,
  createVersion,
  entries,
  envOf,
  isPart,
  keel,
  link,
  nodeSet,
  partOf,
  put,
  readJson,
  records,
  run,
  runHeld,
  sandbox,
  skillNames,
  skillPaths,
  sorted,
  tree,
} from "./create-bin-support.ts";
import { spawnSync } from "node:child_process";

afterAll(cleanAll);
const T = testTime(60_000);
const perm =
  "Run as `node --permission` with reads granted to its own package, the folder and its contents, and in each folder above the folder `package.json`, `pnpm-workspace.yaml`, `node_modules/@keel/cli/package.json` and `.git`; writes to the folder and its contents; no addon, child process or worker: `create-app shop` exits 0 and writes the project, for each kind and inside a workspace, and those flags refuse a write beside the folder and a child process; from Node 25 a connection too, and on every Node the bin's `@keel/*` reach names no process or network API (structure-lint S0019).";
const SLOW = testTime(300_000);
const keys = (m: Map<string, string>): string[] => sorted([...m.keys()]);
/** Part names drawn with seed 1337: 16 lower-case hex digits each. */
const PARTS = fc.sample(fc.stringMatching(/^[0-9a-f]{16}$/), { seed: SEED, numRuns: 6 }).map(partOf);
const part = (i: number): string => PARTS[i % PARTS.length] ?? partOf("0123456789abcdef");
/** Every entry under `dir` with what it holds: a link its target (never followed), a file its bytes, a folder nothing. What "nothing is written" compares. */
const snapshot = (dir: string): string[] =>
  entries(dir).map((e) => {
    const full = join(dir, e);
    const st = lstatSync(full);
    if (st.isSymbolicLink()) return `${e} -> ${readlinkSync(full)}`;
    if (st.isDirectory()) return e;
    return `${e} = ${JSON.stringify(readFileSync(full, "utf8"))}`;
  });
const MARKER = ".keel-create";
/** E1366's two fixes: "remove what it lists, then it" in the clause's words; "remove it alone" as a message telling to remove `.keel-create` and naming none of its paths. */
const FIX_LISTED = "remove what it lists, then it";
const FIX_ALONE = /\bremove it\b/;
/** A marker's text in the spec's form: one path per line, then, when the run judged the folder after its claim, an empty line. */
const markerText = (paths: readonly string[], ended: boolean): string => `${paths.join("\n")}\n${ended ? "\n" : ""}`;
const endsInEmptyLine = (text: string): boolean => text.endsWith("\n\n");
/** The folders of a project's file paths, `/`-ended, each after every path inside it (deepest first). */
const foldersDeepestFirst = (paths: readonly string[]): string[] => {
  const out = new Set<string>();
  for (const p of paths) {
    const parts = p.split("/");
    for (let i = 1; i < parts.length; i++) out.add(`${parts.slice(0, i).join("/")}/`);
  }
  return [...out].sort((a, b) => b.split("/").length - a.split("/").length || a.localeCompare(b));
};
/** E1366's first fix by hand: each listed path that exists, in order (`rm` a file, `rmdir` a folder), then `.keel-create`. */
const removeListed = (folder: string, paths: readonly string[]): void => {
  for (const p of paths) {
    const full = join(folder, p);
    if (!existsSync(full)) continue;
    if (p.endsWith("/")) rmdirSync(full);
    else rmSync(full);
  }
  rmSync(join(folder, MARKER));
};
/** Every file under `dir` but part files at its top. */
const withoutParts = (dir: string): Map<string, string> => new Map([...tree(dir)].filter(([k]) => !isPart(k)));

describe("create-app: it asks nothing", () => {
  it(
    "With standard input an open pipe that nothing writes and no terminal, `create-app shop` in an empty folder exits 0 and writes `shop/`.",
    async () => {
      const cwd = sandbox();
      const r = await run(["shop"], cwd, { stdin: "open" });
      expect(r.status, r.out).toBe(0);
      expect(keys(tree(join(cwd, "shop")))).toEqual(clientSet());
    },
    T,
  );

  it(
    "with standard input a closed pipe, `create-app shop` also exits 0 and writes `shop/`",
    async () => {
      const cwd = sandbox();
      const r = await run(["shop"], cwd, { stdin: "closed" });
      expect(r.status, r.out).toBe(0);
      expect(keys(tree(join(cwd, "shop")))).toEqual(clientSet());
    },
    T,
  );

  it(
    "`create-app` with no argument, in an empty folder `shop`, writes the project into it, named `shop`.",
    async () => {
      const cwd = sandbox();
      const shop = join(cwd, "shop");
      mkdirSync(shop);
      const r = await run([], shop);
      expect(r.status, r.out).toBe(0);
      expect(readJson(tree(shop).get("package.json")).name).toBe("shop");
      expect(keys(tree(shop))).toEqual(clientSet());
    },
    T,
  );
});

describe("create-app: files per kind", () => {
  it(
    "The default project's files are exactly the `client` row, with one `.claude/skills/<name>/SKILL.md` per skill `keel docs` lists.",
    async () => {
      const cwd = sandbox();
      const r = await run(["shop"], cwd);
      expect(r.status, r.out).toBe(0);
      expect(keys(tree(join(cwd, "shop")))).toEqual(clientSet());
      expect(skillPaths().length).toBe(skillNames().length);
      expect(skillNames().length).toBeGreaterThan(0);
    },
    T,
  );

  it(
    '`--adapter static` writes the same paths with `adapter: "static"` in `topology.ts`; `--adapter node` adds exactly `modules/app/loadHome.server.ts`, `deploy/web/Dockerfile` and `deploy/compose.yaml`.',
    async () => {
      const cwd = sandbox();
      const s = await run(["site", "--adapter", "static"], cwd);
      expect(s.status, s.out).toBe(0);
      const site = tree(join(cwd, "site"));
      expect(keys(site)).toEqual(clientSet());
      expect(site.get("topology.ts")).toMatch(/adapter:\s*['"]static['"]/);
      const n = await run(["web", "--adapter", "node"], cwd);
      expect(n.status, n.out).toBe(0);
      const web = tree(join(cwd, "web"));
      expect(keys(web)).toEqual(nodeSet());
      expect(keys(web).filter((p) => !clientSet().includes(p))).toEqual(sorted(NODE_EXTRA));
    },
    T,
  );

  it(
    "For each adapter the tree equals, byte for byte, the one `keel scaffold project` writes with that adapter from a `@keel/cli` of create's version and the same `npm_config_user_agent`.",
    async () => {
      for (const adapter of ["client", "static", "node"]) {
        const cwd = sandbox();
        const made = await run(["shop", "--adapter", adapter], cwd);
        expect(made.status, made.out).toBe(0);
        const other = sandbox();
        link(other);
        const env = envOf(PNPM);
        const r = spawnSync(
          process.execPath,
          [KEEL_BIN, "scaffold", "project", "shop", "--adapter", adapter, "--format=json"],
          {
            cwd: other,
            encoding: "utf8",
            env,
          },
        );
        expect(r.status, `${r.stdout}${r.stderr}`).toBe(0);
        const a = tree(join(cwd, "shop"));
        const b = tree(join(other, "shop"));
        expect(keys(a), adapter).toEqual(keys(b));
        for (const [p, text] of a) expect(text, `${adapter} ${p}`).toBe(b.get(p));
      }
    },
    SLOW,
  );

  it(
    "Every `@keel/*` entry of an app's `package.json` is create's version with no range, and `engines.node` is `>=22.15`.",
    async () => {
      const cwd = sandbox();
      const r = await run(["shop"], cwd);
      expect(r.status, r.out).toBe(0);
      const pkg = readJson(tree(join(cwd, "shop")).get("package.json"));
      let seen = 0;
      for (const field of ["dependencies", "devDependencies", "peerDependencies"]) {
        const deps = pkg[field];
        if (typeof deps !== "object" || deps === null) continue;
        for (const [k, range] of Object.entries(deps)) {
          if (!k.startsWith("@keel/")) continue;
          seen += 1;
          expect(range, `${field} ${k}`).toBe(createVersion());
        }
      }
      expect(seen).toBeGreaterThan(0);
      const engines = pkg.engines;
      expect(typeof engines === "object" && engines !== null ? Reflect.get(engines, "node") : undefined).toBe(
        ">=22.15",
      );
    },
    T,
  );

  it(
    "A `client` or `static` project has no file named `*.server.ts`, no `deploy/` folder, and no file outside `AGENTS.md` and `.claude/` holding `KEEL_SECRET`, `createApp` or `identity`.",
    async () => {
      const cwd = sandbox();
      for (const adapter of ["client", "static"]) {
        const r = await run([adapter, "--adapter", adapter], cwd);
        expect(r.status, r.out).toBe(0);
        for (const [p, text] of tree(join(cwd, adapter))) {
          expect(p, p).not.toMatch(/\.server\.ts$/);
          expect(p.startsWith("deploy/"), p).toBe(false);
          if (p === "AGENTS.md" || p.startsWith(".claude/")) continue;
          for (const w of ["KEEL_SECRET", "createApp", "identity"]) expect(text, `${p} ${w}`).not.toContain(w);
        }
      }
    },
    T,
  );

  it(
    "`--library @acme/charts` writes the `library` files at the folder's root with `.gitignore` and the agent files, and `package.json` names `@acme/charts`.",
    async () => {
      const cwd = sandbox();
      const r = await run(["charts", "--library", "@acme/charts"], cwd);
      expect(r.status, r.out).toBe(0);
      const t = tree(join(cwd, "charts"));
      const lib = [
        "package.json",
        "module.ts",
        "src/index.ts",
        "src/Example.tsx",
        "test/Example.test.ts",
        "test/Example.e2e.ts",
        "tokens.ts",
        "tsconfig.json",
        "tsconfig.build.json",
        "vitest.config.ts",
        "README.md",
      ];
      expect(keys(t)).toEqual(sorted([...lib, ".gitignore", "AGENTS.md", "CLAUDE.md", ...skillPaths()]));
      expect(readJson(t.get("package.json")).name).toBe("@acme/charts");
      expect(t.get("AGENTS.md")).toContain("keel-library");
    },
    T,
  );

  it(
    "`@keel/create-app`'s `skills/<name>/SKILL.md` equal `keel docs <name>` of `@keel/cli` at the same version, byte for byte.",
    async () => {
      // the shipped copies (`prepack`'s `skills/` in the package) and the copies written into a project
      const shipped = join(REPO, "packages/create-app/skills");
      expect(
        existsSync(shipped),
        "packages/create-app/skills is absent: it is copied from packages/cli/skills by prepack",
      ).toBe(true);
      expect(readdirSync(shipped).sort()).toEqual(skillNames());
      const dir = sandbox();
      link(dir);
      put(
        dir,
        "package.json",
        `${JSON.stringify({ name: "x", version: "0.0.0", dependencies: { "@keel/cli": "*" } })}\n`,
      );
      const cwd = sandbox();
      const r = await run(["shop"], cwd);
      expect(r.status, r.out).toBe(0);
      const written = tree(join(cwd, "shop"));
      for (const n of skillNames()) {
        const doc = keel(dir, ["docs", n]).records.find((x) => x.kind === "docs.skill");
        expect(typeof doc?.text, n).toBe("string");
        expect(readFileSync(join(shipped, n, "SKILL.md"), "utf8"), n).toBe(doc?.text);
        expect(written.get(`.claude/skills/${n}/SKILL.md`), n).toBe(doc?.text);
      }
    },
    T,
  );
});

describe("create-app: the folder", () => {
  it(
    "In a folder holding `notes.txt`, `create-app` reports E1360, exits 1 and writes nothing; in one holding only `.git` and `.DS_Store` it writes the project.",
    async () => {
      const cwd = sandbox();
      put(cwd, "shop/notes.txt", "keep\n");
      const before = entries(join(cwd, "shop"));
      const r = await run(["shop"], cwd);
      expect(r.status).toBe(1);
      expect(r.out).toContain("E1360");
      expect(r.out).toContain("--existing");
      expect(entries(join(cwd, "shop"))).toEqual(before);
      const ok = sandbox();
      mkdirSync(join(ok, "shop/.git"), { recursive: true });
      put(ok, "shop/.DS_Store", "x");
      const g = await run(["shop"], ok);
      expect(g.status, g.out).toBe(0);
      expect(keys(tree(join(ok, "shop"))).filter((p) => p !== ".DS_Store")).toEqual(clientSet());
    },
    T,
  );

  it(
    "With `--existing`, a folder holding `README.md` gets the project and its `README.md` unchanged, and one holding `package.json` gets E1361 naming `package.json`, one also holding `tokens.ts` and `topology.ts` one E1361 whose `paths` are the three; nothing is written.",
    async () => {
      const cwd = sandbox();
      put(cwd, "shop/README.md", "mine\n");
      const r = await run(["shop", "--existing"], cwd);
      expect(r.status, r.out).toBe(0);
      const t = tree(join(cwd, "shop"));
      expect(t.get("README.md")).toBe("mine\n");
      expect(keys(t)).toEqual(clientSet());
      const other = sandbox();
      put(other, "shop/package.json", '{"name":"mine"}\n');
      const before = entries(join(other, "shop"));
      const bad = await run(["shop", "--existing"], other);
      expect(bad.status).toBe(1);
      expect(bad.out).toContain("E1361");
      expect(bad.out).toContain("package.json");
      expect(entries(join(other, "shop"))).toEqual(before);
      expect(tree(join(other, "shop")).get("package.json")).toBe('{"name":"mine"}\n');
      // A folder holding three files the project writes: one E1361 whose `paths` are the three, each on its own detail line in compact.
      const three = sandbox();
      for (const f of ["tokens.ts", "topology.ts", "package.json", "README.md"]) put(three, `shop/${f}`, "mine\n");
      const beforeThree = entries(join(three, "shop"));
      const compact = await run(["shop", "--existing", "--format=compact"], three);
      expect(compact.status).toBe(1);
      const lines = compact.stdout.split("\n");
      expect(lines.filter((l) => l.includes("E1361"))).toHaveLength(1);
      const head = lines.findIndex((l) => l.includes("E1361"));
      const detail = lines.slice(head + 1, head + 4);
      // A path is relative to the working folder (OUTPUT.md), so `shop/package.json`; the spec fixes the three paths, not the prefix.
      const bare = (l: string): string => l.trim().replace(/^shop\//, "");
      expect(detail.map(bare)).toEqual(["package.json", "tokens.ts", "topology.ts"]);
      expect(detail.every((l) => /^\s+\S/.test(l))).toBe(true);
      const json = await run(["shop", "--existing", "--format=json"], three);
      const e1361 = records(json.stdout).filter((x) => x.code === "E1361");
      expect(e1361).toHaveLength(1);
      expect(Array.isArray(e1361[0]?.paths) ? e1361[0]?.paths.map((x) => bare(String(x))) : []).toEqual([
        "package.json",
        "tokens.ts",
        "topology.ts",
      ]);
      expect(entries(join(three, "shop"))).toEqual(beforeThree);
    },
    T,
  );

  it(
    "Run by a user whom file modes bind (not root), with `--existing` and an empty read-only `public/`, `create-app` reports E1365 naming `public/keel-mark.svg` and leaves the folder as it was.",
    async () => {
      const cwd = sandbox();
      const shop = join(cwd, "shop");
      mkdirSync(join(shop, "public"), { recursive: true });
      chmodSync(join(shop, "public"), 0o555);
      const before = entries(shop);
      try {
        const r = await run(["shop", "--existing"], cwd);
        expect(r.status).toBe(1);
        expect(r.out).toContain("E1365");
        expect(r.out).toContain("public/keel-mark.svg");
        expect(entries(shop)).toEqual(before);
      } finally {
        chmodSync(join(shop, "public"), 0o755);
      }
    },
    T,
  );

  it(
    "A folder holding `.keel-create` is E1366 naming it, with or without `--existing`, whether or not it also holds a part file",
    async () => {
      for (const flags of [[], ["--existing"]]) {
        for (const [i, withPart] of [false, true].entries()) {
          const cwd = sandbox();
          const name = part(i);
          put(cwd, "shop/.keel-create", `${name}\npackage.json\n`);
          if (withPart) put(cwd, `shop/${name}`, `${name}\npackage.json\n`);
          const before = snapshot(join(cwd, "shop"));
          const where = `${flags.join(" ")} with a part file: ${withPart}`;
          const r = await run(["shop", ...flags], cwd);
          expect(r.status, `${where} ${r.out}`).toBe(1);
          expect(r.out, where).toContain("E1366");
          expect(r.out, where).toContain(".keel-create");
          expect(snapshot(join(cwd, "shop")), where).toEqual(before);
        }
      }
    },
    T,
  );

  it(
    "A folder holding `.keel-create` is E1366, its message saying to remove what it lists, then it, where `.keel-create` ends in an empty line, and to remove it alone otherwise",
    async () => {
      for (const flags of [[], ["--existing"]]) {
        for (const ended of [true, false]) {
          const cwd = sandbox();
          const name = part(2);
          put(cwd, `shop/${MARKER}`, markerText([name, "package.json"], ended));
          const before = snapshot(cwd);
          const where = `${flags.join(" ")} a marker ${ended ? "ending" : "not ending"} in an empty line`;
          const r = await run(["shop", ...flags], cwd);
          expect(r.status, `${where} ${r.out}`).toBe(1);
          expect(r.out, where).toContain("E1366");
          expect(r.out, where).toContain(MARKER);
          if (ended) {
            expect(r.out, where).toContain(FIX_LISTED);
            expect(r.out, `${where}: the message says which`).not.toMatch(FIX_ALONE);
          } else {
            expect(r.out, where).toMatch(FIX_ALONE);
            expect(r.out, `${where}: the message says which`).not.toContain(FIX_LISTED);
            expect(r.out, `${where}: it alone`).not.toContain("package.json");
          }
          expect(snapshot(cwd), where).toEqual(before);
        }
      }
    },
    T,
  );

  it(
    "a `.keel-create` that is a folder is E1360, and with `--existing` E1365 (a folder empty or holding a file, and a symbolic link to a folder); nothing is written",
    async () => {
      type Form = { what: string; make: (cwd: string) => void };
      const forms: Form[] = [
        { what: "an empty folder", make: (cwd) => mkdirSync(join(cwd, "shop", MARKER), { recursive: true }) },
        { what: "a folder holding a file", make: (cwd) => put(cwd, `shop/${MARKER}/kept.txt`, "kept\n") },
        {
          what: "a symbolic link to a folder outside",
          make: (cwd) => {
            put(cwd, "outside/kept.txt", "kept\n");
            symlinkSync(join(cwd, "outside"), join(cwd, "shop", MARKER));
          },
        },
      ];
      for (const form of forms) {
        const where = `${MARKER} as ${form.what}`;
        const cwd = sandbox();
        mkdirSync(join(cwd, "shop"));
        form.make(cwd);
        const before = snapshot(cwd);
        const r = await run(["shop"], cwd);
        expect(r.status, `${where} ${r.out}`).toBe(1);
        expect(r.out, where).toContain("E1360");
        expect(r.out, where).not.toContain("E1366");
        expect(snapshot(cwd), where).toEqual(before);

        const ex = sandbox();
        put(ex, "shop/notes.txt", "keep\n");
        form.make(ex);
        const exBefore = snapshot(ex);
        const e = await run(["shop", "--existing"], ex);
        expect(e.status, `--existing ${where} ${e.out}`).toBe(1);
        expect(e.out, `--existing ${where}`).toContain("E1365");
        expect(e.out, `--existing ${where}`).not.toContain("E1366");
        expect(snapshot(ex), `--existing ${where}`).toEqual(exBefore);
      }
    },
    T,
  );

  it(
    "A folder holding only part files is not E1360: `create-app` exits 0, writes the project and leaves no part file; with `--existing`, in a folder holding files and a part file, whoever wrote it, the same.",
    async () => {
      // A part file a killed run leaves is empty or partly written, and a user's own file of that name holds anything: each is judged, one part file and two.
      const texts = ["", `${part(0)}\npackage.js`, "my own notes, not the tool's\n"];
      for (const [i, text] of texts.entries()) {
        const names = i === 1 ? [part(i), part(i + 1)] : [part(i)];
        const where = `${names.join(", ")} holding ${JSON.stringify(text)}`;
        const cwd = sandbox();
        for (const n of names) put(cwd, `shop/${n}`, text);
        const r = await run(["shop"], cwd);
        expect(r.status, `${where} ${r.out}`).toBe(0);
        expect(r.out, where).not.toContain("E1360");
        expect(keys(tree(join(cwd, "shop"))), where).toEqual(clientSet());
        const left = entries(join(cwd, "shop"));
        expect(left.filter(isPart), where).toEqual([]);
        expect(left, where).not.toContain(".keel-create");

        const ex = sandbox();
        put(ex, "shop/notes.txt", "keep\n");
        put(ex, "shop/sub/deep.txt", "deep\n");
        for (const n of names) put(ex, `shop/${n}`, text);
        const e = await run(["shop", "--existing"], ex);
        expect(e.status, `--existing ${where} ${e.out}`).toBe(0);
        const t = tree(join(ex, "shop"));
        expect(t.get("notes.txt"), where).toBe("keep\n");
        expect(t.get("sub/deep.txt"), where).toBe("deep\n");
        expect(keys(t), where).toEqual(sorted([...clientSet(), "notes.txt", "sub/deep.txt"]));
        const exLeft = entries(join(ex, "shop"));
        expect(exLeft.filter(isPart), where).toEqual([]);
        expect(exLeft, where).not.toContain(".keel-create");
      }
    },
    T,
  );

  it(
    "A part name that is a folder, or a symbolic link to a file or to nothing, is E1360, and with `--existing` E1361 naming it (`/`-ended for a folder); nothing is written.",
    async () => {
      type Form = { what: string; folder: boolean; make: (cwd: string, name: string) => void };
      const forms: Form[] = [
        {
          what: "an empty folder",
          folder: true,
          make: (cwd, n) => mkdirSync(join(cwd, "shop", n), { recursive: true }),
        },
        { what: "a folder holding a file", folder: true, make: (cwd, n) => put(cwd, `shop/${n}/kept.txt`, "kept\n") },
        {
          what: "a symbolic link to a file outside the folder",
          folder: false,
          make: (cwd, n) => {
            put(cwd, "outside.txt", "outside\n");
            symlinkSync(join(cwd, "outside.txt"), join(cwd, "shop", n));
          },
        },
        {
          what: "a symbolic link to nothing",
          folder: false,
          make: (cwd, n) => symlinkSync(join(cwd, "missing.txt"), join(cwd, "shop", n)),
        },
      ];
      for (const [i, form] of forms.entries()) {
        const name = part(i);
        const where = `${name} as ${form.what}`;
        const cwd = sandbox();
        mkdirSync(join(cwd, "shop"));
        form.make(cwd, name);
        const before = snapshot(cwd);
        const r = await run(["shop"], cwd);
        expect(r.status, `${where} ${r.out}`).toBe(1);
        expect(r.out, where).toContain("E1360");
        expect(snapshot(cwd), where).toEqual(before);

        const ex = sandbox();
        put(ex, "shop/notes.txt", "keep\n");
        form.make(ex, name);
        const exBefore = snapshot(ex);
        const e = await run(["shop", "--existing"], ex);
        expect(e.status, `--existing ${where} ${e.out}`).toBe(1);
        expect(e.out, where).toContain("E1361");
        expect(e.out, where).toContain(form.folder ? `${name}/` : name);
        const json = await run(["shop", "--existing", "--format=json"], ex);
        const e1361 = records(json.stdout).filter((x) => x.code === "E1361");
        expect(e1361, `--existing ${where} ${json.out}`).toHaveLength(1);
        const named = JSON.stringify(e1361[0]);
        if (form.folder) expect(named, where).toContain(`${name}/`);
        else {
          expect(named, where).toContain(name);
          expect(named, where).not.toContain(`${name}/`);
        }
        expect(snapshot(ex), where).toEqual(exBefore);
      }
    },
    T,
  );

  it(
    "A file `.keel-create.part` is E1360, and with `--existing` it is left as it is.",
    async () => {
      expect(PART_NAME.test(".keel-create.part")).toBe(false);
      for (const text of ["", ".keel-create.part\npackage.json\n", "my own notes\n"]) {
        const where = `.keel-create.part holding ${JSON.stringify(text)}`;
        const cwd = sandbox();
        put(cwd, "shop/.keel-create.part", text);
        const before = snapshot(cwd);
        const r = await run(["shop"], cwd);
        expect(r.status, `${where} ${r.out}`).toBe(1);
        expect(r.out, where).toContain("E1360");
        expect(snapshot(cwd), where).toEqual(before);

        const ex = sandbox();
        put(ex, "shop/.keel-create.part", text);
        const e = await run(["shop", "--existing"], ex);
        expect(e.status, `--existing ${where} ${e.out}`).toBe(0);
        const t = tree(join(ex, "shop"));
        expect(t.get(".keel-create.part"), where).toBe(text);
        expect(keys(t), where).toEqual(sorted([...clientSet(), ".keel-create.part"]));
        expect(entries(join(ex, "shop")).filter(isPart), where).toEqual([]);
      }
    },
    T,
  );

  it(
    "a run killed mid-write leaves a folder E1366 names, its `.keel-create` ending in an empty line: `.keel-create` lists every path the run writes and a run writes it first; E1366's message says to remove what it lists, then it",
    async () => {
      const cwd = sandbox();
      const held = await runHeld(["shop"], cwd);
      expect(held.stalled, "the bin never reached a second file write the preload could hold").toBe(true);
      const marker = tree(join(cwd, "shop")).get(".keel-create") ?? "";
      expect(marker.split("\n")[0], "the marker's first line").toMatch(PART_NAME);
      for (const path of clientSet()) expect(marker, path).toContain(path);
      expect(endsInEmptyLine(marker), `the marker of a run that wrote a file:\n${marker}`).toBe(true);
      const ended = await held.finish("SIGKILL");
      expect(ended.status).not.toBe(0);
      const left = entries(join(cwd, "shop"));
      expect(left).toContain(".keel-create");
      const again = await run(["shop"], cwd);
      expect(again.status).toBe(1);
      expect(again.out).toContain("E1366");
      expect(again.out).toContain(".keel-create");
      expect(again.out).toContain(FIX_LISTED);
      expect(again.out).not.toMatch(FIX_ALONE);
      const existing = await run(["shop", "--existing"], cwd);
      expect(existing.status).toBe(1);
      expect(existing.out).toContain("E1366");
      expect(entries(join(cwd, "shop"))).toEqual(left);
    },
    T,
  );

  it(
    "E1366 the folder holds `.keel-create`, another run's, stopped or still running, which lists that run's paths, or none when empty (fix: make sure no `create-app` runs in the folder; then, where `.keel-create` ends in an empty line, remove each path it lists that exists, in order, then it; otherwise remove it alone, as that run wrote no file of its plan; the message says which)",
    async () => {
      // "which lists that run's paths, or none when empty" says what `.keel-create` holds, not what the diagnostic prints. Two planted states, each with `--existing` and
      // without: a marker ending in an empty line whose listed files exist (one listed path does not, and the folder may hold a file it does not list), and a marker with no
      // empty line at the end, beside its part file, over a folder holding a finished project's files. The refused run changes nothing; then the message's fix is followed by hand.
      for (const flags of [[], ["--existing"]]) {
        const existing = flags.length > 0;
        const setup = (cwd: string): void => {
          mkdirSync(join(cwd, "shop"), { recursive: true });
          if (existing) put(cwd, "shop/notes.txt", "keep\n");
        };

        // A judged marker: its listed paths are its run's where they exist.
        {
          const cwd = sandbox();
          setup(cwd);
          const shop = join(cwd, "shop");
          const priorTree = tree(shop);
          const prior = entries(shop);
          const name = part(3);
          const listed = [name, "package.json", "tokens.ts", "modules/app/module.ts", "modules/app/", "modules/"];
          put(cwd, `shop/${name}`, markerText(listed, true));
          put(cwd, "shop/package.json", "{}\n");
          put(cwd, "shop/modules/app/module.ts", "x\n");
          put(cwd, `shop/${MARKER}`, markerText(listed, true));
          const before = snapshot(cwd);
          const where = `${flags.join(" ")} a marker ending in an empty line`;
          const r = await run(["shop", ...flags], cwd);
          expect(r.status, `${where} ${r.out}`).toBe(1);
          expect(r.out, where).toContain("E1366");
          expect(r.out, where).toContain(MARKER);
          expect(r.out, where).toContain("create-app");
          expect(r.out, where).toContain(FIX_LISTED);
          expect(r.out, `${where}: the message says which`).not.toMatch(FIX_ALONE);
          expect(snapshot(cwd), `${where}: the refused run removed something`).toEqual(before);
          removeListed(shop, listed);
          expect(entries(shop), `${where}: after the fix`).toEqual(prior);
          expect(tree(shop), `${where}: after the fix`).toEqual(priorTree);
          const next = await run(["shop", ...flags], cwd);
          expect(next.status, `${where}: a run after the fix ${next.out}`).toBe(0);
          expect(keys(tree(shop)), where).toEqual(sorted([...clientSet(), ...priorTree.keys()]));
          expect(entries(shop).filter(isPart), where).toEqual([]);
          expect(entries(shop), where).not.toContain(MARKER);
        }

        // A marker with no empty line at the end, over another run's finished project: its run wrote no file of its plan.
        {
          const cwd = sandbox();
          setup(cwd);
          const shop = join(cwd, "shop");
          const done = await run(["shop", ...flags], cwd);
          expect(done.status, `the finished project ${done.out}`).toBe(0);
          const finished = tree(shop);
          const name = part(4);
          const listed = [name, ...clientSet(), ...foldersDeepestFirst(clientSet())];
          put(cwd, `shop/${name}`, markerText(listed, false));
          put(cwd, `shop/${MARKER}`, markerText(listed, false));
          const before = snapshot(cwd);
          const where = `${flags.join(" ")} a marker with no empty line at the end over a finished project`;
          const r = await run(["shop", ...flags], cwd);
          expect(r.status, `${where} ${r.out}`).toBe(1);
          expect(r.out, where).toContain("E1366");
          expect(r.out, where).toContain(MARKER);
          expect(r.out, where).toContain("create-app");
          expect(r.out, where).toMatch(FIX_ALONE);
          expect(r.out, `${where}: the message says which`).not.toContain(FIX_LISTED);
          for (const p of ["package.json", "modules/"])
            expect(r.out, `${where}: it alone, yet names ${p}`).not.toContain(p);
          expect(snapshot(cwd), `${where}: the refused run removed something`).toEqual(before);
          rmSync(join(shop, MARKER));
          const after = withoutParts(shop);
          expect(keys(after), `${where}: after the fix, the finished project's files`).toEqual(keys(finished));
          for (const [k, v] of finished) expect(after.get(k), `${where}: ${k} after the fix`).toBe(v);
          // The folder now holds a finished project: a run judges it as at the start, E1360, or E1361 with `--existing` (every plan writes `package.json`).
          const next = await run(["shop", ...flags], cwd);
          expect(next.status, `${where}: a run after the fix ${next.out}`).toBe(1);
          expect(next.out, where).toContain(existing ? "E1361" : "E1360");
          const kept = withoutParts(shop);
          for (const [k, v] of finished) expect(kept.get(k), `${where}: ${k} after the next run`).toBe(v);
          expect(keys(kept), where).toEqual(keys(finished));
        }
      }
    },
    T,
  );

  it(
    "a SIGTERM delivered after the first file is written leaves the folder as it was, exit 143",
    async () => {
      for (const made of [false, true]) {
        const cwd = sandbox();
        if (made) mkdirSync(join(cwd, "shop"));
        const before = entries(cwd);
        const held = await runHeld(["shop"], cwd);
        expect(held.stalled, "the bin never reached a second file write the preload could hold").toBe(true);
        expect(entries(join(cwd, "shop")).length).toBeGreaterThan(0);
        const r = await held.finish("SIGTERM");
        expect(r.status, r.out).toBe(143);
        expect(r.out).toContain("E1367");
        expect(entries(cwd), `folder made by the run: ${!made}`).toEqual(before);
      }
    },
    T,
  );

  it(
    "E1367 interrupted; this run's files are removed (fix: run it again): a SIGINT is exit 130 and the folder is as it was",
    async () => {
      const cwd = sandbox();
      mkdirSync(join(cwd, "shop"));
      const before = entries(cwd);
      const held = await runHeld(["shop"], cwd);
      expect(held.stalled, "the bin never reached a second file write the preload could hold").toBe(true);
      const r = await held.finish("SIGINT");
      expect(r.status, r.out).toBe(130);
      expect(r.out).toContain("E1367");
      expect(r.out).toMatch(/run it again/);
      expect(entries(cwd)).toEqual(before);
    },
    T,
  );

  it(
    "an interruption removes only this run's files: with `--existing`, the files the folder held stay",
    async () => {
      const cwd = sandbox();
      put(cwd, "shop/README.md", "mine\n");
      put(cwd, "shop/notes.txt", "keep\n");
      const before = entries(join(cwd, "shop"));
      const held = await runHeld(["shop", "--existing"], cwd);
      expect(held.stalled, "the bin never reached a second file write the preload could hold").toBe(true);
      const r = await held.finish("SIGTERM");
      expect(r.status, r.out).toBe(143);
      expect(entries(join(cwd, "shop"))).toEqual(before);
      expect(tree(join(cwd, "shop")).get("README.md")).toBe("mine\n");
    },
    T,
  );

  it(
    "a run removes `.keel-create` last: a finished run leaves none",
    async () => {
      const cwd = sandbox();
      const r = await run(["shop"], cwd);
      expect(r.status, r.out).toBe(0);
      expect(entries(join(cwd, "shop"))).not.toContain(".keel-create");
    },
    T,
  );

  it(
    "where the folder's file system ignores case, `agents.md` or `Modules/` collides with `AGENTS.md` or `modules/` and E1361's `paths` holds both spellings",
    async () => {
      const probe = sandbox();
      put(probe, "Probe.txt", "x");
      const caseless = existsSync(join(probe, "probe.txt"));
      for (const [entry, a, b] of [
        ["agents.md", "AGENTS.md", "agents.md"],
        ["Modules/x.txt", "Modules/", "modules/"],
      ] as const) {
        const cwd = sandbox();
        put(cwd, `shop/${entry}`, "mine\n");
        const r = await run(["shop", "--existing", "--format=json"], cwd);
        const e1361 = records(r.stdout).filter((x) => x.code === "E1361");
        if (!caseless) {
          expect(r.status, `${entry} ${r.out}`).toBe(0);
          expect(e1361).toHaveLength(0);
          continue;
        }
        expect(r.status, `${entry} ${r.out}`).toBe(1);
        expect(e1361).toHaveLength(1);
        const paths = Array.isArray(e1361[0]?.paths)
          ? e1361[0]?.paths.map((x) => String(x).replace(/^shop\//, ""))
          : [];
        expect(paths).toEqual(expect.arrayContaining([a, b]));
      }
    },
    T,
  );

  it(
    "E1357: a write a link carries out of the folder is refused, naming nothing written outside (Writes are judged as k.scaffold Links says)",
    async () => {
      // k.create Rules: "links E1357"; k.scaffold Links: a target whose nearest existing ancestor's real path is outside the root refuses the whole set.
      const cwd = sandbox();
      const outside = join(cwd, "outside");
      mkdirSync(outside);
      mkdirSync(join(cwd, "shop"));
      symlinkSync(outside, join(cwd, "shop/public"));
      const r = await run(["shop", "--existing"], cwd);
      expect(r.status).toBe(1);
      expect(r.out).toContain("E1357");
      expect(entries(outside)).toEqual([]);
      expect(entries(join(cwd, "shop"))).toEqual(["public"]);
    },
    T,
  );

  it(
    "Names: a folder `My Site` is E1352 whose message holds `--name my-site`; `--name vite` and `--library charts` are each E1352, nothing written.",
    async () => {
      const cwd = sandbox();
      const a = await run(["My Site"], cwd);
      expect(a.status).toBe(1);
      expect(a.out).toContain("E1352");
      expect(a.out).toContain("--name my-site");
      const b = await run(["shop", "--name", "vite"], cwd);
      expect(b.status).toBe(1);
      expect(b.out).toContain("E1352");
      const c = await run(["lib", "--library", "charts"], cwd);
      expect(c.status).toBe(1);
      expect(c.out).toContain("E1352");
      expect(entries(cwd)).toEqual([]);
    },
    T,
  );

  it(
    "A project name or folder is accepted exactly when it fits `[a-z][a-z0-9-]*` of at most 64 characters, else E1352 and nothing written (property).",
    async () => {
      const names = fc.oneof(
        fc
          .stringMatching(/^[a-z][a-z0-9-]{0,20}$/)
          .filter((n) => !["vite", "vitest", "typescript", "react"].includes(n)),
        fc.stringMatching(/^[A-Z][a-zA-Z0-9]{0,10}$/),
        fc.stringMatching(/^[0-9][a-z0-9]{0,10}$/),
      );
      const samples = fc.sample(names, { seed: SEED, numRuns: 8 });
      for (const name of samples) {
        const cwd = sandbox();
        const fits = /^[a-z][a-z0-9-]*$/.test(name);
        const asFolder = await run([name], cwd);
        expect(asFolder.status, `${name} ${asFolder.out}`).toBe(fits ? 0 : 1);
        if (!fits) {
          expect(asFolder.out).toContain("E1352");
          expect(entries(cwd)).toEqual([]);
        } else {
          expect(readJson(tree(join(cwd, name)).get("package.json")).name).toBe(name);
        }
        const dir2 = sandbox();
        const asName = await run(["proj", "--name", name], dir2);
        expect(asName.status, `${name} ${asName.out}`).toBe(fits ? 0 : 1);
      }
    },
    SLOW,
  );
});

describe("create-app: package manager and workspace", () => {
  it(
    'With `npm_config_user_agent` `npm/10.9.0 node/v22.15.0` the bin writes `packageManager: "npm@10.9.0"` and prints `next npm install` (the plan\'s share is in create-plan.test.ts).',
    async () => {
      // Clause 14 text is `With npm_config_user_agent npm/10.9.0 ...`; the bin reads the variable and nothing else of the environment.
      const cwd = sandbox();
      const r = await run(["shop", "--format=compact"], cwd, { userAgent: "npm/10.9.0 node/v22.15.0" });
      expect(r.status, r.out).toBe(0);
      const t = tree(join(cwd, "shop"));
      expect(readJson(t.get("package.json")).packageManager).toBe("npm@10.9.0");
      expect(t.get(".github/workflows/ci.yml")).toContain("npm ci");
      expect(r.stdout.split("\n")).toContain("next npm install");
      expect(r.stdout.split("\n")).toContain("next npx --no keel dev");
    },
    T,
  );

  it(
    "Below a folder whose `pnpm-workspace.yaml` lists `apps/*`, `create-app apps/b` writes no `turbo.json`, CI workflow or `packageManager`, and prints `next pnpm install`; `create-app b` run in `apps/` there reports no W1364; `create-app tools/b` reports W1364 and writes the project.",
    async () => {
      const cwd = sandbox();
      put(cwd, "pnpm-workspace.yaml", "packages:\n  - apps/*\n");
      const r = await run(["apps/b"], cwd);
      expect(r.status, r.out).toBe(0);
      const t = tree(join(cwd, "apps/b"));
      expect(t.has("turbo.json")).toBe(false);
      expect(keys(t).some((p) => p.startsWith(".github/"))).toBe(false);
      expect(readJson(t.get("package.json"))).not.toHaveProperty("packageManager");
      expect(r.stdout.split("\n")).toContain("next pnpm install");
      const inApps = await run(["c"], join(cwd, "apps"));
      expect(inApps.status, inApps.out).toBe(0);
      expect(inApps.out).not.toContain("W1364");
      expect(tree(join(cwd, "apps/c")).has("package.json")).toBe(true);
      const o = await run(["tools/b"], cwd);
      expect(o.status, o.out).toBe(0);
      expect(o.out).toContain("W1364");
      expect(tree(join(cwd, "tools/b")).has("package.json")).toBe(true);
    },
    T,
  );

  it(
    "With `node_modules/@keel/cli` at another version above the target, `create-app` reports E1363 naming both versions and writes nothing.",
    async () => {
      const cwd = sandbox();
      put(cwd, "node_modules/@keel/cli/package.json", `${JSON.stringify({ name: "@keel/cli", version: "9.8.7" })}\n`);
      const before = entries(cwd);
      const r = await run(["shop"], cwd);
      expect(r.status).toBe(1);
      expect(r.out).toContain("E1363");
      expect(r.out).toContain("9.8.7");
      expect(r.out).toContain(createVersion());
      expect(r.out).toContain("pnpm create @keel/app@9.8.7");
      expect(entries(cwd)).toEqual(before);
    },
    T,
  );
});

describe("create-app: usage errors", () => {
  it(
    "`--adapter node --library @a/b`, a second folder argument and `--nope` are each E1052, exit 2, nothing written.",
    async () => {
      for (const args of [
        ["x", "--adapter", "node", "--library", "@a/b"],
        ["one", "two"],
        ["x", "--nope"],
      ]) {
        const cwd = sandbox();
        const r = await run(args, cwd);
        expect(r.status, args.join(" ")).toBe(2);
        expect(r.out, args.join(" ")).toContain("E1052");
        expect(entries(cwd), args.join(" ")).toEqual([]);
      }
    },
    T,
  );
});

describe("create-app: what it does not do", () => {
  /** The clause's grants for a project written to `<cwd>/<folder>`: reads of the bin's own package (the repo's `packages/` and `node_modules/`, since a source run has no bundle), of the folder and its contents, and in each folder above it `package.json`, `pnpm-workspace.yaml`, `node_modules/@keel/cli/package.json` and `.git`; writes to the folder and its contents; no addon, child process or worker. */
  const grantFor = (cwd: string, folder: string): string[] => {
    const target = join(cwd, folder);
    const grant = [
      "--permission",
      `--allow-fs-read=${join(REPO, "packages")}`,
      `--allow-fs-read=${join(REPO, "packages")}/*`,
      `--allow-fs-read=${join(REPO, "node_modules")}`,
      `--allow-fs-read=${join(REPO, "node_modules")}/*`,
      `--allow-fs-read=${target}`,
      `--allow-fs-read=${target}/*`,
      `--allow-fs-write=${target}`,
      `--allow-fs-write=${target}/*`,
    ];
    for (let dir = dirname(target); ; dir = dirname(dir)) {
      for (const f of ["package.json", "pnpm-workspace.yaml", "node_modules/@keel/cli/package.json", ".git"])
        grant.push(`--allow-fs-read=${join(dir, f)}`);
      if (dirname(dir) === dir) break;
    }
    return grant;
  };

  it(
    perm,
    async () => {
      const cwd = realpathSync(sandbox());
      const grant = grantFor(cwd, "shop");
      // The grant is as tight as the clause says: the same flags refuse a write beside the folder, a read beside it and a child process.
      const probe = spawnSync(
        process.execPath,
        [
          ...grant,
          "-e",
          `const fs=require("node:fs");const cp=require("node:child_process");const code=(f)=>{try{f();return "allowed"}catch(e){return e.code}};` +
            `console.log(JSON.stringify([code(()=>fs.writeFileSync(${JSON.stringify(join(cwd, "beside.txt"))},"x")),code(()=>fs.readFileSync(${JSON.stringify(join(cwd, "other.txt"))})),code(()=>cp.spawnSync("true"))]));`,
        ],
        { encoding: "utf8", cwd },
      );
      expect(probe.stdout.trim(), probe.stderr).toBe(
        JSON.stringify(["ERR_ACCESS_DENIED", "ERR_ACCESS_DENIED", "ERR_ACCESS_DENIED"]),
      );
      for (const [name, flags, expected] of [
        ["shop", [], clientSet()],
        ["site", ["--adapter", "static"], clientSet()],
        ["web", ["--adapter", "node"], nodeSet()],
      ] as const) {
        const r = await run([name, ...flags], cwd, { nodeArgs: grantFor(cwd, name) });
        expect(r.status, `${name} ${r.out}`).toBe(0);
        expect(keys(tree(join(cwd, name)))).toEqual(expected);
      }
      const lib = await run(["charts", "--library", "@acme/charts"], cwd, { nodeArgs: grantFor(cwd, "charts") });
      expect(lib.status, lib.out).toBe(0);
      expect(readJson(tree(join(cwd, "charts")).get("package.json")).name).toBe("@acme/charts");
      // inside a workspace
      put(cwd, "pnpm-workspace.yaml", "packages:\n  - apps/*\n");
      const ws = await run(["apps/b"], cwd, { nodeArgs: grantFor(cwd, "apps/b") });
      expect(ws.status, ws.out).toBe(0);
      expect(tree(join(cwd, "apps/b")).has("package.json")).toBe(true);
      expect(entries(cwd).filter((p) => !/^(shop|site|web|charts|apps|pnpm-workspace\.yaml)(\/|$)/.test(p))).toEqual(
        [],
      );
    },
    SLOW,
  );

  // The connection half of the clause needs Node 25: older Node's permission model has no network grant to withhold, so `net.connect` is allowed there.
  it.skipIf(Number(process.versions.node.split(".")[0]) < 25)(
    `${perm}: the connection half`,
    () => {
      const cwd = realpathSync(sandbox());
      const shop = join(cwd, "shop");
      const probe = spawnSync(
        process.execPath,
        [
          "--permission",
          `--allow-fs-write=${shop}`,
          `--allow-fs-write=${shop}/*`,
          "-e",
          `const net=require("node:net");let c;try{const s=net.connect(9,"127.0.0.1");s.on("error",()=>{});s.destroy();c="allowed"}catch(e){c=e.code}console.log(c)`,
        ],
        { encoding: "utf8", cwd },
      );
      expect(probe.stdout.trim(), probe.stderr).toBe("ERR_ACCESS_DENIED");
    },
    T,
  );

  it(
    "It starts no process (no install, no `git init`), opens no connection, reads no environment value but `npm_config_user_agent`, `KEEL_AGENT` and `CI`, writes only inside the folder and reads outside it only the files Workspace names: nothing but the project is on disk after a run.",
    async () => {
      const cwd = sandbox();
      const r = await run(["shop"], cwd);
      expect(r.status, r.out).toBe(0);
      expect(entries(cwd).filter((p) => p !== "shop" && !p.startsWith("shop/"))).toEqual([]);
      const names = entries(join(cwd, "shop"));
      for (const bad of [
        "node_modules/",
        ".git/",
        "pnpm-lock.yaml",
        "package-lock.json",
        "yarn.lock",
        "bun.lock",
        "bun.lockb",
      ]) {
        expect(names, bad).not.toContain(bad);
      }
    },
    T,
  );
});

describe("create-app: output", () => {
  const compactLines = (s: string): string[] => s.split("\n").filter((l) => l !== "");

  it(
    'In compact a run prints one `create <path>` line per file, then the `next` lines, then `ok create shop client <n> created`, with no ANSI escape; `--format=json` prints one record per line ending in `summary`; `--dry-run` prints `would create <path>` per file and `ok create --dry-run shop client <n> planned`, json records carry `"dry-run": true`, and nothing is written.',
    async () => {
      const cwd = sandbox();
      const r = await run(["shop", "--format=compact"], cwd);
      expect(r.status, r.out).toBe(0);
      expect(r.out).not.toContain(String.fromCharCode(27));
      const written = keys(tree(join(cwd, "shop")));
      const lines = compactLines(r.stdout);
      expect(lines.slice(0, written.length)).toEqual(written.map((p) => `create ${p}`));
      const rest = lines.slice(written.length);
      expect(rest.at(-1)).toBe(`ok create shop client ${written.length} created`);
      const next = rest.slice(0, -1);
      expect(next.length).toBeGreaterThan(0);
      expect(next.every((l) => l.startsWith("next "))).toBe(true);
      expect(next).toContain("next cd shop");
      expect(next.indexOf("next pnpm install")).toBeGreaterThan(next.indexOf("next cd shop"));
      expect(next.indexOf("next pnpm keel dev")).toBeGreaterThan(next.indexOf("next pnpm install"));

      const jcwd = sandbox();
      const j = await run(["shop", "--format=json"], jcwd);
      expect(j.status, j.out).toBe(0);
      const recs = records(j.stdout);
      const rawLines = j.stdout.split("\n").filter((l) => l.trim() !== "");
      expect(recs.length).toBe(rawLines.length);
      expect(recs.at(-1)?.kind).toBe("summary");
      expect(recs.filter((x) => x.kind === "scaffold.edit").length).toBe(written.length);
      expect(
        recs
          .slice(0, -1)
          .map((x) => x.kind)
          .filter((k, i, a) => a.indexOf(k) === i),
      ).toEqual(["scaffold.edit", "create.next"]);

      const dcwd = sandbox();
      const d = await run(["shop", "--dry-run", "--format=json"], dcwd);
      expect(d.status, d.out).toBe(0);
      expect(entries(dcwd)).toEqual([]);
      const dr = records(d.stdout);
      expect(dr.slice(0, -1)).toEqual(recs.slice(0, -1).map((x) => ({ ...x, "dry-run": true })));
      expect(dr.at(-1)?.kind).toBe("summary");
      expect(dr.every((x) => x["dry-run"] === true)).toBe(true);
      expect(recs.some((x) => "dry-run" in x)).toBe(false);
      const dc = await run(["shop", "--dry-run", "--format=compact"], dcwd);
      expect(entries(dcwd)).toEqual([]);
      const dlines = compactLines(dc.stdout);
      expect(dlines.slice(0, written.length)).toEqual(written.map((p) => `would create ${p}`));
      expect(dlines.at(-1)).toBe(`ok create --dry-run shop client ${written.length} planned`);
    },
    T,
  );
});

describe("create-app: a fresh project", () => {
  const checks = (proj: string, kind: "app" | "library"): void => {
    const check = keel(proj, ["check"]);
    expect(check.status, check.out.slice(-600)).toBe(0);
    const test = keel(proj, ["test"]);
    expect(test.status, test.out.slice(-600)).toBe(0);
    if (kind === "app") {
      const build = keel(proj, ["build"]);
      expect(build.status, build.out.slice(-600)).toBe(0);
    } else {
      const pack = keel(proj, ["pack"]);
      expect(pack.status, pack.out.slice(-600)).toBe(0);
      const verify = keel(proj, ["pack", "--frozen"]);
      expect(verify.status, verify.out.slice(-600)).toBe(0);
    }
    const before = tree(proj);
    const sync = keel(proj, ["docs", "--sync"]);
    expect(sync.status, sync.out.slice(-600)).toBe(0);
    const after = tree(proj);
    for (const [p, text] of before) expect(after.get(p), p).toBe(text);
    expect(keys(after).filter((p) => !before.has(p) && !p.startsWith("dist/") && !p.startsWith(".keel/"))).toEqual([]);
  };
  const kinds: [string, string[]][] = [
    ["client", []],
    ["static", ["--adapter", "static"]],
    ["node", ["--adapter", "node"]],
  ];
  for (const [kind, flags] of kinds) {
    it(
      `From the packed tarballs, in an empty folder, \`client\`, \`static\` and \`node\` each after its install pass \`keel check\`, \`keel test\` and \`keel build\`, \`--library\` passes \`keel check\`, \`keel test\`, \`keel pack\` and then \`keel pack --frozen\`, and in each \`keel docs --sync\` writes nothing: the ${kind} project`,
      async () => {
        const cwd = sandbox();
        link(cwd);
        const r = await run(["shop", ...flags], cwd);
        expect(r.status, r.out).toBe(0);
        checks(join(cwd, "shop"), "app");
      },
      SLOW,
    );
  }
  it(
    "the library project, with its own install resolved from the same links",
    async () => {
      const cwd = sandbox();
      link(cwd);
      const r = await run(["charts", "--library", "@acme/charts"], cwd);
      expect(r.status, r.out).toBe(0);
      checks(join(cwd, "charts"), "library");
    },
    SLOW,
  );
});
