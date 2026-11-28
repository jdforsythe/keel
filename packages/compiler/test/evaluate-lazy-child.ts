// Child process for evaluate-lazy-globals.test.ts (not a test file): evaluates `modules/m/routes.ts` of the app folder
// argv[2] in plain Node and prints `{ problems, routes }` (the route ids), or `{ failed }`, the message an evaluation
// that gave no result throws.
import { evaluateProject } from "../src/internal/evaluateProject.ts";

const root = process.argv[2] ?? "";
try {
  const r = await evaluateProject({ root, tokensFile: undefined, routesFiles: ["modules/m/routes.ts"], usages: [] });
  process.stdout.write(`${JSON.stringify({ problems: r.problems, routes: Object.keys(r.routes) })}\n`);
} catch (e) {
  process.stdout.write(`${JSON.stringify({ failed: e instanceof Error ? e.message : String(e) })}\n`);
}
