// `listFolder` (k.create-folder Folder): every entry under a folder, relative, `/`-separated and sorted per folder, a
// folder ending in `/`; `node_modules` and `.git` listed and not entered; a link to a folder listed as a folder and not
// entered, a link to a file or to nothing listed as a file; a folder that cannot be read lists nothing.
import { mkdirSync, symlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tempDir } from "@keel/tooling/test-tmp";
import { describe, expect, it } from "vitest";
import { listFolder } from "../src/listFolder.ts";

describe("listFolder", () => {
  it("lists nested entries by their path from the folder, and leaves node_modules, .git and linked folders unentered", () => {
    const dir = tempDir("keel-listfolder-");
    mkdirSync(join(dir, "src", "deep"), { recursive: true });
    writeFileSync(join(dir, "src", "deep", "x.ts"), "");
    writeFileSync(join(dir, "src", "a.ts"), "");
    writeFileSync(join(dir, "zeta.txt"), "");
    mkdirSync(join(dir, "node_modules", "pkg"), { recursive: true });
    mkdirSync(join(dir, ".git"));
    writeFileSync(join(dir, ".git", "HEAD"), "");
    symlinkSync(join(dir, "src"), join(dir, "linked"));
    symlinkSync(join(dir, "zeta.txt"), join(dir, "alias.txt"));
    symlinkSync(join(dir, "missing"), join(dir, "dangling"));
    expect(listFolder(dir)).toEqual([
      ".git/",
      "alias.txt",
      "dangling",
      "linked/",
      "node_modules/",
      "src/",
      "src/a.ts",
      "src/deep/",
      "src/deep/x.ts",
      "zeta.txt",
    ]);
  });

  it("a folder that does not exist lists nothing", () => {
    expect(listFolder(join(tempDir("keel-listfolder-"), "none"))).toEqual([]);
  });
});
