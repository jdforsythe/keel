// Child for marker-whole.test.ts (not a test file): runs `writePlan(folder, files)` and sends itself SIGKILL just
// before the run's `at`-th call into the file system (sync calls and `fs/promises` writes), so a test can stop a run at
// any boundary between two calls. The count starts at `writePlan`'s call: the loader's own reads while the modules
// import (some 270 opens and closes) come before the run and are not its boundaries. Arguments: folder, at, the files
// as JSON pairs, and `nolink` for a volume without hard links (the `link` seam fails with ENOTSUP). Prints the number
// of calls on a full run.
import fs from "node:fs";
import fsp from "node:fs/promises";
import { syncBuiltinESMExports } from "node:module";

const [folder = "", atText = "-1", filesText = "[]", mode = ""] = process.argv.slice(2);
const at = Number(atText);
let calls = 0;
/** Whether the run has started: calls before it are the module loading's, not counted. */
let armed = false;

function count(target: object, name: string): void {
  const original: unknown = Reflect.get(target, name);
  if (typeof original !== "function") return;
  Reflect.set(target, name, (...args: unknown[]): unknown => {
    if (!armed) return Reflect.apply(original, target, args);
    if (calls === at) process.kill(process.pid, "SIGKILL");
    calls += 1;
    return Reflect.apply(original, target, args);
  });
}
for (const name of [
  "openSync",
  "closeSync",
  "writeFileSync",
  "writeSync",
  "linkSync",
  "unlinkSync",
  "mkdirSync",
  "rmSync",
  "rmdirSync",
])
  count(fs, name);
count(fsp, "writeFile");
syncBuiltinESMExports();

const parsed: unknown = JSON.parse(filesText);
const files = new Map<string, string>();
if (Array.isArray(parsed))
  for (const pair of parsed)
    if (Array.isArray(pair) && typeof pair[0] === "string" && typeof pair[1] === "string") files.set(pair[0], pair[1]);
const { writePlan } = await import("../src/writePlan.ts");
const noLinks = (): void => {
  throw Object.assign(new Error("no hard links here"), { code: "ENOTSUP" });
};
armed = true;
const r = await writePlan(folder, files, mode === "nolink" ? { link: noLinks } : {});
process.stdout.write(`${JSON.stringify({ ok: "ok" in r, calls })}\n`);
