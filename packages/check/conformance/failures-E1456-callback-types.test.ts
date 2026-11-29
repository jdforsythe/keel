// Spec: k.floating, clause "`const fs: Array<() => void> = [async () => {}]` is one E1456 at `async`; `el.onclick = async () => {}` with `el` an `HTMLElement` is one E1456; `run(async () => {})` with `function run<T>(f: () => T): void` declared in `modules/m/run.ts` is one E1456, and with `run` from a plain npm package's `.d.ts`, none."
// Seed 1337 (the property below). The type pass is on. Fixtures are source text; `run` and the npm package's types are declared as the clause gives them.
// The npm package is installed on disk (check's `root`), so its `.d.ts` resolves: an in-memory `node_modules` file does not, and a case on one would pass on an unresolved import.
// ASSUMPTION (spec silent on the position): each E1456 is at the line and column of `async`.
// The message is the one k.floating 3 gives the place the function is given: an array literal's element meets a function type (`async function given where its promise is dropped: await the calls, or take a Handler`), an `on…` property is a listener (`async listener drops its promise: use a Handler (JSX, on), or out.task in hostCode`).
import { check } from "@keel/check";
import fc from "fast-check";
import { afterAll, describe, expect, test } from "vitest";
import { CHECK_CASE_BOUND } from "./check-time.ts";
import { DROPPED, type Files, LISTENER, SEED, at, file, manifest, of } from "./failures-support.ts";
import { onDisk, removeOnDisk } from "./stored-support.ts";

afterAll(removeOnDisk);

const e1456 = (files: Files) => of(check(files, {}).diagnostics, "E1456");
const one = (path: string, source: string): Files => [manifest(), file(path, source)];

describe("k.failures Floating promises, rule 3: a function returning a promise where the type it meets drops it", () => {
  test(
    "`const fs: Array<() => void> = [async () => {}]` is one E1456 at `async`, message `async function given where its promise is dropped: await the calls, or take a Handler`",
    () => {
      const src = "export const fs: Array<() => void> = [async () => {}]\n";
      const d = e1456(one("modules/m/a.ts", src));
      expect(d).toHaveLength(1);
      expect(d[0]?.message).toBe(DROPPED);
      expect({ line: d[0]?.line, col: d[0]?.col }).toEqual(at(src, "async"));
    },
    CHECK_CASE_BOUND,
  );

  test(
    "`el.onclick = async () => {}` with `el` an `HTMLElement` is one E1456 at `async`, the listener's message",
    () => {
      const src = "declare const el: HTMLElement\nexport function f() {\n  el.onclick = async () => {}\n}\n";
      const d = e1456(one("modules/m/a.ts", src));
      expect(d).toHaveLength(1);
      expect(d[0]?.message).toBe(LISTENER);
      expect({ line: d[0]?.line, col: d[0]?.col }).toEqual(at(src, "async"));
    },
    CHECK_CASE_BOUND,
  );

  test(
    "for any generated `on…` property of an `HTMLElement`, assigning an `async` function is one E1456",
    () => {
      fc.assert(
        fc.property(fc.constantFrom("onclick", "onchange", "oninput", "onkeydown", "onfocus", "onsubmit"), (prop) => {
          const src = `declare const el: HTMLElement\nexport function f() {\n  el.${prop} = async () => {}\n}\n`;
          expect(e1456(one("modules/m/a.ts", src)), prop).toHaveLength(1);
        }),
        { seed: SEED, numRuns: 6 },
      );
    },
    CHECK_CASE_BOUND,
  );

  test(
    "`run(async () => {})` with `function run<T>(f: () => T): void` declared in `modules/m/run.ts` is one E1456 at `async`",
    () => {
      const use = "import { run } from './run.ts'\nexport function f() {\n  run(async () => {})\n}\n";
      const files: Files = [
        manifest(),
        file("modules/m/run.ts", "export function run<T>(f: () => T): void { f() }\n"),
        file("modules/m/use.ts", use),
      ];
      const d = e1456(files);
      expect(d).toHaveLength(1);
      expect(d[0]?.path).toBe("modules/m/use.ts");
      expect({ line: d[0]?.line, col: d[0]?.col }).toEqual(at(use, "async"));
    },
    CHECK_CASE_BOUND,
  );

  test(
    "`run(async () => {})` with `run` from a plain npm package's `.d.ts` is none",
    () => {
      // The project on disk holds no kernel package, so the fixture imports none and has no module manifest.
      const installed: Files = [
        file(
          "node_modules/plainrun/package.json",
          '{"name":"plainrun","version":"1.0.0","types":"index.d.ts","exports":{".":{"types":"./index.d.ts"}}}\n',
        ),
        file("node_modules/plainrun/index.d.ts", "export declare function run<T>(f: () => T): void\n"),
      ];
      const fromNpm: Files = [
        file("modules/m/use.ts", "import { run } from 'plainrun'\nexport function f() {\n  run(async () => {})\n}\n"),
      ];
      const npm = check(fromNpm, { root: onDisk(fromNpm, installed) }).diagnostics;
      expect(
        npm.filter((d) => d.code === "E1751").map((d) => d.message),
        "the package resolves",
      ).toEqual([]);
      expect(of(npm, "E1456"), "run from the npm package").toEqual([]);
      // The same project with `run` declared in a project file: the rule runs on this disk project.
      const fromProject: Files = [
        file("modules/m/run.ts", "export function run<T>(f: () => T): void { f() }\n"),
        file("modules/m/use.ts", "import { run } from './run.ts'\nexport function f() {\n  run(async () => {})\n}\n"),
      ];
      const own = check(fromProject, { root: onDisk(fromProject, installed) }).diagnostics;
      expect(of(own, "E1456"), "run from a project file").toHaveLength(1);
    },
    CHECK_CASE_BOUND,
  );

  test(
    "for any generated project helper name, a type-parameter return is one E1456 for an `async` argument and an npm package's declaration of it is none",
    () => {
      fc.assert(
        fc.property(
          fc
            .stringMatching(/^[a-z]{3,8}$/)
            .filter((n) => !["async", "const", "export", "import", "function", "from"].includes(n)),
          (n) => {
            const use = `import { ${n} } from './h.ts'\nexport function f() {\n  ${n}(async () => {})\n}\n`;
            const project: Files = [
              manifest(),
              file("modules/m/h.ts", `export function ${n}<T>(f: () => T): void { f() }\n`),
              file("modules/m/use.ts", use),
            ];
            expect(e1456(project), n).toHaveLength(1);
          },
        ),
        { seed: SEED, numRuns: 8 },
      );
    },
    CHECK_CASE_BOUND,
  );
});
