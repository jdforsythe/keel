import type { Diag } from "./Diag.ts";
import { makeDiag } from "./makeDiag.ts";

/** `<code> <path>[:<line>:<col>] <message>`: a path is one word with a `/` or a `.` in it. */
const NOTE = /^([EWI]\d{4}) (?:([^\s:]*[/.][^\s:]*)(?::(\d+):(\d+))? )?(.*)$/;
/** `E1050 <path>:<line>:<col> <message>`: a refusal at a project file. */
const LOCATED = /^E1050 ([^\s:]+):(\d+):(\d+) (.*)$/s;
/** The spec section a build step's code points to when its line names no position to read. */
const SEE: Readonly<Record<string, string>> = { E1819: "k.gamut" };

/**
 * A Keel-coded line of a build step (`E1006 modules/a/a.contract.ts failed to evaluate: boom`, `W1005 .keel/routes.json
 * differed ...`) as a diagnostic record: the code, the path (and `:line:col`) when the second word is one, and the rest as
 * the message. An E1050 is located only at the project file its line names, its message starting with what was
 * refused. A code with no position of its own carries its spec section as `see` (E1819: k.gamut). A line that does
 * not start with a code is `undefined`.
 */
export function noteDiag(line: string): Diag | undefined {
  const m = NOTE.exec(line.trim());
  if (m === null) return undefined;
  const [, code = "", path, ln, col, message = ""] = m;
  if (code === "E1050") {
    const at = LOCATED.exec(line.trim());
    return at === null
      ? makeDiag(code, line.trim().slice("E1050 ".length))
      : makeDiag(code, at[4] ?? "", { path: at[1], line: Number(at[2]), col: Number(at[3]) });
  }
  const at = ln === undefined || col === undefined ? {} : { line: Number(ln), col: Number(col) };
  const see = SEE[code];
  return makeDiag(code, message, {
    ...(path === undefined ? {} : { path, ...at }),
    ...(see === undefined ? {} : { see }),
  });
}
