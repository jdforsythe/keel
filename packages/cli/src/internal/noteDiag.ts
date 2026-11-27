import type { Diag } from "./Diag.ts";
import { makeDiag } from "./makeDiag.ts";

/** `<code> <path>[:<line>:<col>] <message>`: a path is one word with a `/` or a `.` in it. */
const NOTE = /^([EWI]\d{4}) (?:([^\s:]*[/.][^\s:]*)(?::(\d+):(\d+))? )?(.*)$/;

/**
 * A Keel-coded line of a build step (`E1006 modules/a/a.contract.ts failed to evaluate: boom`, `W1005 .keel/routes.json
 * differed ...`) as a diagnostic record: the code, the path (and `:line:col`) when the second word is one, and the rest as
 * the message.
 * A line that does not start with a code is `undefined`.
 */
export function noteDiag(line: string): Diag | undefined {
  const m = NOTE.exec(line.trim());
  if (m === null) return undefined;
  const [, code = "", path, ln, col, message = ""] = m;
  const at = ln === undefined || col === undefined ? {} : { line: Number(ln), col: Number(col) };
  return makeDiag(code, message, path === undefined ? {} : { path, ...at });
}
