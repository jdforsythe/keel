import { createHash } from "node:crypto";
import type { OutRecord } from "../types/OutRecord.ts";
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

/** The thrown value's form, as k.serverlog writes one: its class and a fingerprint, never its text. */
function formOf(e: unknown): string {
  const name = e instanceof Error ? e.constructor.name || "Error" : "value";
  let text = "";
  try {
    text = e instanceof Error ? `${e.name}: ${e.message}` : String(e);
  } catch {
    text = "";
  }
  return `${name} #${createHash("sha256").update(text).digest("hex").slice(0, 8)}`;
}

/**
 * The process's `unhandledRejection` while a `keel` command evaluates app code (k.cli Stray rejections): each
 * rejection no code handled is one E1577 record, `uncaught rejection in work of route -: ` then the value's form, at
 * its top app frame under `cwd`, with no thrown text. `take` stops listening and gives the records.
 */
export function strayRejections(cwd: string): { take(): OutRecord[] } {
  const records: OutRecord[] = [];
  const on = (e: unknown): void => {
    try {
      // The record is located at the top app frame of the value's stack, when it has one.
      const top = /^(.*):(\d+):(\d+)$/.exec(framesOf(e, cwd)[0] ?? "");
      const at = top === null ? {} : { path: top[1], line: Number(top[2]), col: Number(top[3]) };
      records.push(
        makeDiag("E1577", `uncaught rejection in work of route -: ${formOf(e)}`, { ...at, see: "k.deploy" }),
      );
    } catch {
      records.push(makeDiag("E1577", "uncaught rejection in work of route -: value", { see: "k.deploy" }));
    }
  };
  process.on("unhandledRejection", on);
  return {
    take: () => {
      process.off("unhandledRejection", on);
      return records;
    },
  };
}
