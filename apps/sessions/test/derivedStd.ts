import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { stdArtifact } from "@keel/compiler";

/**
 * The app's `std.json` as `keel build` derives it from the module manifests on disk (k.module Std config), in a file of
 * its own under the temp folder: a test reads the derivation of the tree it runs over, never the view in `.keel/`,
 * which a clean checkout does not hold and a frozen run does not write (k.derived). `drop` removes the folder. A
 * manifest's `std` entry that fails (E1158) throws.
 */
export function derivedStd(root = process.cwd()): { file: string; drop: () => void } {
  const modules = join(root, "modules");
  const files = readdirSync(modules, { withFileTypes: true })
    .filter((e) => e.isDirectory())
    .flatMap((e) => {
      const path = `modules/${e.name}/module.ts`;
      try {
        return [{ path, source: readFileSync(join(root, path), "utf8") }];
      } catch {
        return [];
      }
    });
  const std = stdArtifact(files);
  if (std.diagnostics.length > 0) throw new Error(std.diagnostics.map((d) => `${d.code} ${d.message}`).join("; "));
  const dir = mkdtempSync(join(tmpdir(), "keel-std-"));
  const file = join(dir, "std.json");
  writeFileSync(file, JSON.stringify({ data: std.data, hash: std.hash }));
  return { file, drop: () => rmSync(dir, { recursive: true, force: true }) };
}
