import fs from "node:fs";

const held = new Set<string>();
const sweep = (): void => {
  for (const dir of held) fs.rmSync(dir, { recursive: true, force: true });
};

/**
 * The temp folders the command's evaluations hold (k.evaluator End): `add` one as it is made, `remove` it (which
 * deletes it) as its evaluation ends. A process that exits while one is held, as an app module's `process.exit` during
 * `keel dev`'s start load ends it, deletes each on `exit`.
 */
export const evaluationTemps = {
  add(dir: string): void {
    if (held.size === 0) process.on("exit", sweep);
    held.add(dir);
  },
  remove(dir: string): void {
    fs.rmSync(dir, { recursive: true, force: true });
    if (!held.delete(dir)) return;
    if (held.size === 0) process.off("exit", sweep);
  },
};
