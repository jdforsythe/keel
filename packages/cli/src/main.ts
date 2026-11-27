import { existsSync } from "node:fs";
import { join } from "node:path";
// The `keel` binary, loaded by its entry (`bin.ts`): the only surface that touches the process. Everything goes
// through `run` with a host `Io`: the engine loads the files each operation needs and applies its effects; `mcp` and
// `lsp` stream over stdio.
// `dev` hands serving to Vite when `vite.config.ts` exists, running the project's Vite in this process (`devStart`);
// `build` runs its disk half (`routes.json`, `surface.json`, the Vite builds) through the host `Io.build`, as MCP does.
import { markNoPage } from "@keel/reactive/internal";
import { WriteRefused } from "./internal/WriteRefused.ts";
import { hostIo } from "./internal/hostIo.ts";
import { refusedRun } from "./internal/refusedRun.ts";
import { taskRefusal } from "./internal/taskRefusal.ts";
import { taskRefusedRun } from "./internal/taskRefusedRun.ts";
import { run } from "./run.ts";

// No page runs in this process: a task any command's evaluation of app code starts is E1209 (k.task Where it runs).
markNoPage();
const argv = process.argv.slice(2);
const head = argv[0];
const cwd = process.cwd();
const serving = (head === "mcp" || head === "lsp") && argv.length === 1;

const dev =
  head === "dev" && existsSync(join(cwd, "vite.config.ts"))
    ? await (await import("./internal/devStart.ts")).devStart(argv, cwd)
    : undefined;
if (dev !== undefined) {
  if (!dev.serving) {
    process.exitCode = dev.code;
    // A dev server that was created and closed may leave Vite's handles behind; the output is flushed, then the
    // process ends.
    process.stderr.write(dev.stderr, () => process.stdout.write(dev.stdout, () => process.exit()));
  }
} else {
  const io = hostIo(serving);
  // A write a symlink would carry out of the project refuses the edit set: E1357, nothing written (`applyWrites`).
  const r = await run(argv, io).catch((e: unknown) => {
    if (e instanceof WriteRefused) return refusedRun(e.paths, argv, io);
    const refused = taskRefusal(e, cwd);
    if (refused !== undefined) return taskRefusedRun(refused, argv, io);
    throw e;
  });
  // stderr first: the trailer in stdout is the last thing a terminal shows.
  if (r.stderr !== "") process.stderr.write(r.stderr);
  if (r.stdout !== "") process.stdout.write(r.stdout);
  process.exitCode = r.code;
  if (serving) process.exit();
}
