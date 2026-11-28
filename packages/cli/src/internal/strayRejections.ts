import { strayForm } from "@keel/compiler/internal";
import type { OutRecord } from "../types/OutRecord.ts";
import { heldStrays } from "./heldStrays.ts";
import { holdStray } from "./holdStray.ts";
import { makeDiag } from "./makeDiag.ts";

/** An `Error`'s first stack positions under `cwd` and outside `node_modules`, as `<path>:<line>:<col>` from `cwd`. */
function framesOf(e: unknown, cwd: string): string[] {
  const stack: unknown = e instanceof Error ? Reflect.get(e, "stack") : undefined;
  if (typeof stack !== "string") return [];
  const out: string[] = [];
  for (const l of stack.split("\n").slice(1)) {
    const m = /((?:file:\/\/)?\/[^():]+):(\d+):(\d+)\)?$/.exec(l.trim());
    const file = m?.[1]?.replace(/^file:\/\//, "");
    if (m === null || file === undefined || file.includes("/node_modules/") || !file.startsWith(`${cwd}/`)) continue;
    out.push(`${file.slice(cwd.length + 1)}:${m[2]}:${m[3]}`);
    if (out.length === 5) break;
  }
  return out;
}

/**
 * The process's `unhandledRejection` while a `keel` command evaluates app code (k.process Stray rejections): each
 * rejection no code handled is one E1577 record, `uncaught rejection in work of route -: ` then the value's form
 * (`strayForm`), at its top app frame under `cwd` in the source as written, with no thrown text, held with those of the command's Vite
 * processes (`holdStray`). `take` stops listening and gives the records.
 */
export function strayRejections(cwd: string): { take(): OutRecord[] } {
  const on = (e: unknown): void => {
    try {
      // The record is located at the top app frame of the value's stack, when it has one.
      const top = /^(.*):(\d+):(\d+)$/.exec(framesOf(e, cwd)[0] ?? "");
      const at = top === null ? {} : { path: top[1], line: Number(top[2]), col: Number(top[3]) };
      holdStray(
        makeDiag("E1577", `uncaught rejection in work of route -: ${strayForm(e)}`, { ...at, see: "k.process" }),
      );
    } catch {
      holdStray(makeDiag("E1577", "uncaught rejection in work of route -: value", { see: "k.process" }));
    }
  };
  // Node maps each frame through the evaluated module's inline source map, so the record names the source line.
  const mapped = process.sourceMapsEnabled;
  process.setSourceMapsEnabled(true);
  process.on("unhandledRejection", on);
  return {
    take: () => {
      process.off("unhandledRejection", on);
      process.setSourceMapsEnabled(mapped);
      return heldStrays.splice(0);
    },
  };
}
