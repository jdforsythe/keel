// k.evaluator Start and End: when the command that started an evaluator is interrupted (SIGTERM, SIGINT) or exits
// while it runs, the evaluator ends and both its folders are removed: its working folder and the folder of its entry.
// The command is evaluate-killed-child.ts, given a temp folder of its own (`TMPDIR`) for the working folder. No
// generated input (seed not used).
import { type ChildProcess, spawn } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, realpathSync, writeFileSync } from "node:fs";
import path from "node:path";
import { testTime } from "@keel/tooling/test-time";
import { tempDir } from "@keel/tooling/test-tmp";
import { afterAll, expect, test } from "vitest";

const started: ChildProcess[] = [];
afterAll(() => {
  for (const c of started) if (c.exitCode === null && c.signalCode === null) c.kill("SIGKILL");
});

const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));
async function until(ok: () => boolean, ms: number): Promise<boolean> {
  for (let left = Math.ceil(ms / 25); left > 0; left--) {
    if (ok()) return true;
    await sleep(25);
  }
  return ok();
}

test.each([["SIGTERM"], ["SIGINT"]] as const)(
  "a command ended by %s mid-evaluation leaves neither the evaluator's working folder nor its entry's folder",
  async (signal) => {
    const base = realpathSync(tempDir(".tmp-interrupted-", import.meta.dirname));
    const tmp = path.join(base, "tmp");
    const dir = path.join(base, "entry");
    mkdirSync(tmp);
    mkdirSync(dir);
    writeFileSync(path.join(dir, "entry.mjs"), "setInterval(() => {}, 10); await new Promise(() => {});\n");
    const helper = spawn(
      process.execPath,
      [path.join(import.meta.dirname, "evaluate-killed-child.ts"), path.join(dir, "entry.mjs"), "30000"],
      { stdio: "ignore", env: { ...process.env, TMPDIR: tmp } },
    );
    started.push(helper);
    const working = (): string[] => readdirSync(tmp).filter((n) => n.startsWith("keel-evaluator-"));
    expect(await until(() => working().length === 1, testTime(10_000))).toBe(true);
    const ended = new Promise<void>((done) => helper.once("close", () => done()));
    helper.kill(signal);
    await ended;
    expect(working()).toEqual([]);
    expect(existsSync(dir)).toBe(false);
  },
  testTime(40_000),
);
