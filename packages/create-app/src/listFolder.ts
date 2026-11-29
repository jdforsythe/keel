import { lstatSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

/** Folders whose contents no plan writes into, listed by name only. */
const OPAQUE = new Set(["node_modules", ".git"]);

/** Every entry under `abs`, relative and `/`-separated, a folder ending in `/`; `node_modules`, `.git` and links not entered. */
export function listFolder(abs: string): string[] {
  const out: string[] = [];
  const walk = (rel: string): void => {
    let names: string[] = [];
    try {
      names = readdirSync(join(abs, rel)).sort();
    } catch {
      return;
    }
    for (const n of names) {
      const p = rel === "" ? n : `${rel}/${n}`;
      const st = lstatSync(join(abs, p), { throwIfNoEntry: false });
      // A link to a folder is listed as a folder and not entered: what is behind it is outside, and a write through it
      // is the links judgement's to refuse (E1357).
      const linkedDir =
        st?.isSymbolicLink() === true && statSync(join(abs, p), { throwIfNoEntry: false })?.isDirectory() === true;
      if (st?.isDirectory() === true || linkedDir) {
        out.push(`${p}/`);
        if (!OPAQUE.has(n) && !linkedDir) walk(p);
      } else out.push(p);
    }
  };
  walk("");
  return out;
}
