// Spec: k.failures, clause "`scope(fn, { onError: () => {} })`, `scope(fn, { onError: (_e) => {} })` and `scope(fn, { onError: (e) => { void e } })` are one E1456 each at the function, message `onError does not read the error`; `(e) => report(e)`, `(e) => { throw e }`, `(e) => { last = e }` with `last` read later, and `onError: h` with `h` from a plain npm package's `.d.ts`, are none."
// Seed 1337 (the property below). The type pass is on. Fixtures are source text in `modules/m/Page.ts` of an in-memory project.
// `onError: h` from a plain npm package is checked on a project on disk (check's `root`), where the package's `.d.ts` resolves and `@keel/reactive` and `@keel/compiler` are linked to this repository's packages: an in-memory `node_modules` file does not resolve.
// ASSUMPTION (spec silent on the position): "at the function" is the line and column of the function's first character, the `(` of an arrow's parameter list.
// ASSUMPTION (spec silent): `onError: h` is judged by `h`'s declaration where a file E1456 reads declares it, and counted as reading where it comes from a plain npm package (Floating promises, rule 4).
import { check } from "@keel/check";
import fc from "fast-check";
import { afterAll, describe, expect, test } from "vitest";
import { CHECK_CASE_BOUND } from "./check-time.ts";
import { type Files, file, manifest, of, at, SEED } from "./failures-support.ts";
import { onDisk, removeOnDisk } from "./stored-support.ts";

afterAll(removeOnDisk);

const MSG = "onError does not read the error";
const PATH = "modules/m/Page.ts";
const HEAD =
  "import { scope } from '@keel/reactive'\ndeclare const fn: () => void\ndeclare const report: (e: unknown) => void\ndeclare let last: unknown\n";
const src = (onError: string, tail = ""): string =>
  `${HEAD}export const s = scope(fn, { onError: ${onError} })\n${tail}`;
const e1456 = (source: string, extra: Files = []) =>
  of(check([manifest(), file(PATH, source), ...extra], {}).diagnostics, "E1456");

describe("k.failures Floating promises, rule 4: a scope's `onError` that does not read its error", () => {
  for (const fnText of ["() => {}", "(_e) => {}", "(e) => { void e }"]) {
    test(
      `\`scope(fn, { onError: ${fnText} })\` is one E1456 at the function, message \`${MSG}\``,
      () => {
        const source = src(fnText);
        const d = e1456(source);
        expect(d).toHaveLength(1);
        expect(d[0]?.message).toBe(MSG);
        expect(d[0]?.path).toBe(PATH);
        expect({ line: d[0]?.line, col: d[0]?.col }).toEqual(at(source, fnText));
      },
      CHECK_CASE_BOUND,
    );
  }

  test(
    "`(e) => report(e)`, `(e) => { throw e }`, `(e) => { last = e }` with `last` read later, and `onError: h` with `h` from a plain npm package's `.d.ts` are none",
    () => {
      expect(e1456(src("(e) => report(e)")), "call argument").toEqual([]);
      expect(e1456(src("(e) => { throw e }")), "thrown").toEqual([]);
      expect(
        e1456(src("(e) => { last = e }", "export const read = () => last\n")),
        "assigned to a binding read later",
      ).toEqual([]);
      const installed: Files = [
        file(
          "node_modules/plainpkg/package.json",
          '{"name":"plainpkg","version":"1.0.0","types":"index.d.ts","exports":{".":{"types":"./index.d.ts"}}}\n',
        ),
        file("node_modules/plainpkg/index.d.ts", "export declare const h: (e: unknown) => void\n"),
      ];
      const onDiskE1456 = (source: string) => {
        const files: Files = [manifest(), file(PATH, source)];
        const ds = check(files, { root: onDisk(files, installed, ["reactive", "compiler"]) }).diagnostics;
        expect(
          ds.filter((d) => d.code === "E1751").map((d) => d.message),
          "the fixture compiles",
        ).toEqual([]);
        return of(ds, "E1456");
      };
      const byName = `import { scope } from '@keel/reactive'\nimport { h } from 'plainpkg'\ndeclare const fn: () => void\nexport const s = scope(fn, { onError: h })\n`;
      expect(onDiskE1456(byName), "h from a plain npm package").toEqual([]);
      // The same project with an `onError` that does not read: the rule runs on this disk project.
      expect(onDiskE1456(byName.replace("onError: h", "onError: () => {}")), "a dropping onError there").toHaveLength(
        1,
      );
    },
    CHECK_CASE_BOUND,
  );

  test(
    "for any generated parameter name, a handler that uses it as a call's argument, a callee, a return or a throw is none, and one that never uses it, or only in `void`, is one E1456",
    () => {
      const name = fc
        .stringMatching(/^[a-z]{3,8}$/)
        .filter((v) => !["void", "report", "last", "scope", "throw", "return", "const", "async", "fn"].includes(v));
      fc.assert(
        fc.property(name, (p) => {
          for (const reads of [
            `(${p}) => report(${p})`,
            `(${p}) => { throw ${p} }`,
            `(${p}) => ${p}`,
            `(${p}) => { ${p}() }`,
          ]) {
            expect(e1456(src(reads)), reads).toEqual([]);
          }
          for (const drops of ["() => {}", `(_${p}) => {}`, `(${p}) => { void ${p} }`, `(${p}) => {}`]) {
            expect(e1456(src(drops)), drops).toHaveLength(1);
          }
        }),
        { seed: SEED, numRuns: 15 },
      );
    },
    CHECK_CASE_BOUND,
  );
});
