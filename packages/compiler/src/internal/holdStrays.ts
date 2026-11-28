import { strayForm } from "./strayForm.ts";

let held = false;

/**
 * In a Vite process a `keel` command starts (`KEEL_NO_PAGE=1`), the evaluation's stray rejections are the command's
 * (k.process Stray rejections): each is one Keel-coded line on stderr, `keel: E1577 uncaught rejection in work of route -: `
 * then its form (`strayForm`), and the process exits 1. Nothing of the thrown value's text or stack is written; the
 * command reads the line and reports it once. Installed once per process.
 */
export function holdStrays(): void {
  if (held) return;
  held = true;
  process.on("unhandledRejection", (e: unknown) => {
    process.exitCode = 1;
    process.stderr.write(`keel: E1577 uncaught rejection in work of route -: ${strayForm(e)}\n`);
  });
}
