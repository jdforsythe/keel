// k.evaluator End: an evaluation's temp folder is deleted as it ends, and one still held when the process exits (an
// app module's `process.exit` during `keel dev`'s start load) is deleted on `exit`.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { fixedTime, testTime } from "@keel/tooling/test-time";
import { tempDir } from "@keel/tooling/test-tmp";
import { afterEach, expect, test } from "vitest";
import { evaluationTemps } from "../src/internal/evaluationTemps.ts";

const MODULE = pathToFileURL(path.join(import.meta.dirname, "..", "src", "internal", "evaluationTemps.ts")).href;
const made: string[] = [];
afterEach(() => {
  for (const d of made.splice(0)) fs.rmSync(d, { recursive: true, force: true });
});

test("remove deletes the folder and leaves no exit listener", () => {
  const dir = tempDir("keel-temps-");
  made.push(dir);
  const before = process.listenerCount("exit");
  evaluationTemps.add(dir);
  expect(process.listenerCount("exit")).toBe(before + 1);
  evaluationTemps.remove(dir);
  expect(fs.existsSync(dir)).toBe(false);
  expect(process.listenerCount("exit")).toBe(before);
});

test(
  "a process that exits while it holds folders deletes each",
  () => {
    const a = tempDir("keel-temps-");
    const b = tempDir("keel-temps-");
    made.push(a, b);
    const script = `const { evaluationTemps } = await import(${JSON.stringify(MODULE)}); evaluationTemps.add(${JSON.stringify(a)}); evaluationTemps.add(${JSON.stringify(b)}); process.exit(1);`;
    const r = spawnSync(process.execPath, ["--input-type=module", "-e", script], {
      encoding: "utf8",
      timeout: testTime(30_000),
    });
    expect(r.status, r.stderr).toBe(1);
    expect(fs.existsSync(a)).toBe(false);
    expect(fs.existsSync(b)).toBe(false);
  },
  fixedTime(60_000),
);
