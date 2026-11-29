import fs from "node:fs";
import path from "node:path";
import { evaluateProject } from "./evaluateProject.ts";

/**
 * What a document's first paint follows (k.schemes First paint): whether the app's tokens have both schemes, and
 * their `choice` themes in `themes` order, and whether they hold a token the motion choice changes (`evaluateProject`). No `tokens.ts`: one scheme, no
 * themes, nothing the motion choice changes.
 */
export async function firstPaint(
  root: string,
): Promise<{ readonly both: boolean; readonly themes: readonly string[]; readonly moves: boolean }> {
  if (!fs.existsSync(path.join(root, "tokens.ts"))) return { both: false, themes: [], moves: false };
  const r = await evaluateProject({ root, tokensFile: "tokens.ts", routesFiles: [], usages: [] });
  return {
    both: r.schemes.includes("light") && r.schemes.includes("dark"),
    themes: r.themes,
    moves: r.moves === true,
  };
}
