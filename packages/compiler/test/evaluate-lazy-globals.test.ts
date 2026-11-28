// k.evaluator End and Realm: a global Node loads on its first read can start WebAssembly work that continues after an
// `await` (on Node 22, the HTTP parser behind `fetch`, `Response` and `Headers`), and that work never meets the
// banner's `WebAssembly` view. So a top-level await that never settles in a bundle that read such a global is E1048,
// and a bundle that waits past that work and reads one still gives its result. Each case runs the whole build-time
// evaluation (bundle, banner, evaluator) from plain Node. No generated input (seed not used).
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fixedTime, testTime } from "@keel/tooling/test-time";
import { tempDir } from "@keel/tooling/test-tmp";
import { afterEach, beforeEach, expect, test } from "vitest";

const packages = path.dirname(fs.realpathSync(path.join(import.meta.dirname, "..", "node_modules", "@keel", "schema")));
let root = "";
beforeEach(() => {
  root = tempDir(".tmp-lazy-", import.meta.dirname);
  fs.mkdirSync(path.join(root, "node_modules", "@keel"), { recursive: true });
  for (const p of fs.readdirSync(packages))
    if (fs.existsSync(path.join(packages, p, "package.json")))
      fs.symlinkSync(path.join(packages, p), path.join(root, "node_modules", "@keel", p));
});
afterEach(() => {
  fs.rmSync(root, { recursive: true, force: true });
});

/** `modules/m/routes.ts` with `head` before one route, evaluated in plain Node: `{ problems, routes }` or `{ failed }`. */
function evaluateWith(head: string): unknown {
  const file = path.join(root, "modules", "m", "routes.ts");
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(
    file,
    [
      'import { loader, manifest } from "@keel/router";',
      'import { contract } from "@keel/router/contract";',
      'import { ok, s } from "@keel/schema";',
      head,
      'const c = contract("m", { "m.a": { method: "GET", path: "/api/m/a", output: s.object({}) } });',
      'const l = loader(c, "m.a", {}, async () => ok({}));',
      'export const routes = manifest(c, { "m.a": { loader: l } });',
      "",
    ].join("\n"),
  );
  const out = execFileSync(process.execPath, [path.join(import.meta.dirname, "evaluate-lazy-child.ts"), root], {
    encoding: "utf8",
    timeout: testTime(50_000),
  });
  return JSON.parse(out);
}

test(
  "a top-level await that never settles after a read of `Response` is E1048, not an evaluator that ended with exit 1",
  () => {
    expect(evaluateWith("void typeof Response; await new Promise(() => {});")).toEqual({
      failed: "E1048 modules/m/routes.ts did not finish evaluating: a top-level await never settles",
    });
  },
  fixedTime(60_000),
);

test(
  "a bundle that waits a second and then reads `fetch` and `Headers` gives its result",
  () => {
    const r = evaluateWith(
      "await new Promise((done) => { setTimeout(done, 1000); }); void typeof fetch; void new Headers().has('a');",
    );
    expect(r).toEqual({ problems: [], routes: ["m.a"] });
  },
  fixedTime(60_000),
);
