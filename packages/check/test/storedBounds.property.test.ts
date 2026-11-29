// The walks of k.stored Keeps, k.given Parameters and k.floating 1 end on any recursive type shape, and give one
// result: generated from a small grammar of aliases, interfaces, unions, arrays and optional properties that name one
// another (cycles, and types that grow as they expand among them). Seed 1337.
import fc from "fast-check";
import ts from "typescript";
import { describe, expect, test } from "vitest";
import { carrierKinds } from "../src/internal/carrierKinds.ts";
import { floatingPromises } from "../src/internal/floatingPromises.ts";
import { storedCarriers } from "../src/internal/storedCarriers.ts";
import { SEED } from "./stored-support.ts";

const RESULT_TYPE =
  "{ readonly ok: true; readonly value: number } | { readonly ok: false; readonly error: { code: 'm.t' } }";
const NAME = "/virtual/a.ts";
const OPTIONS: ts.CompilerOptions = { strict: true, target: ts.ScriptTarget.ES2022, noEmit: true };
const HOST = ts.createCompilerHost(OPTIONS);
/** The default library's files, parsed once for every run. */
const LIBRARY = new Map<string, ts.SourceFile | undefined>();

const programOf = (source: string): { readonly sf: ts.SourceFile; readonly checker: ts.TypeChecker } => {
  const host: ts.CompilerHost = {
    ...HOST,
    getSourceFile: (file, version) => {
      if (file === NAME) return ts.createSourceFile(NAME, source, version, true);
      if (!LIBRARY.has(file)) LIBRARY.set(file, HOST.getSourceFile(file, version));
      return LIBRARY.get(file);
    },
    fileExists: (file) => file === NAME || HOST.fileExists(file),
  };
  const program = ts.createProgram([NAME], OPTIONS, host);
  const sf = program.getSourceFile(NAME);
  if (sf === undefined) throw new Error("no source file");
  return { sf, checker: program.getTypeChecker() };
};

const DECLS = 3;
/** A type written in the grammar: `T` is the declaration's own type parameter, `D0`…`D2` the declarations. */
const shape = fc.letrec<{ readonly ty: string }>((tie) => ({
  ty: fc.oneof(
    { depthSize: "small", withCrossShrink: true },
    fc.constantFrom("T", "R", "Promise<void>", "number"),
    fc.integer({ min: 0, max: DECLS - 1 }).map((j) => `D${j}<T>`),
    fc.integer({ min: 0, max: DECLS - 1 }).map((j) => `D${j}<{ v: T }>`),
    fc.tuple(fc.integer({ min: 0, max: DECLS - 1 }), tie("ty")).map(([j, x]) => `D${j}<${x}>`),
    tie("ty").map((x) => `(${x})[]`),
    tie("ty").map((x) => `${x} | undefined`),
    fc.tuple(tie("ty"), tie("ty")).map(([x, y]) => `${x} | ${y}`),
    fc.tuple(tie("ty"), fc.boolean()).map(([x, optional]) => `{ k${optional ? "?" : ""}: ${x} }`),
  ),
}));
const member = fc.tuple(fc.constantFrom("a", "b", "c"), fc.boolean(), shape.ty);
/** A declaration: an interface or an alias of an object type, beside `undefined` or not. */
const declaration = fc.tuple(
  fc.constantFrom("interface", "alias", "nullable"),
  fc.uniqueArray(member, { minLength: 1, maxLength: 3, selector: ([name]) => name }),
);
const program = fc.array(declaration, { minLength: DECLS, maxLength: DECLS }).map((decls) =>
  [
    `type R = ${RESULT_TYPE}`,
    ...decls.map(([form, members], i) => {
      const body = `{ ${members.map(([name, optional, ty]) => `${name}${optional ? "?" : ""}: ${ty}`).join("; ")} }`;
      if (form === "interface") return `interface D${i}<T> ${body}`;
      return `type D${i}<T> = ${body}${form === "nullable" ? " | undefined" : ""}`;
    }),
    ...Array.from({ length: DECLS }, (_, i) => `type U${i} = D${i}<R>`),
    "declare function ignore(x: unknown): void",
    "declare function mk(): D0<R>",
    ...Array.from({ length: DECLS }, (_, i) => `export function p${i}(t: D${i}<R>): void {\n  ignore(t)\n}`),
    "export function q(): void {\n  ignore(mk())\n  mk()\n}",
    `export type { ${Array.from({ length: DECLS }, (_, i) => `U${i}`).join(", ")} }`,
  ].join("\n"),
);

/** What the type pass of k.stored, k.given and k.floating finds in `source`. */
const judge = (source: string): string[] => {
  const { sf, checker } = programOf(source);
  const owned = (file: string): boolean => file === NAME;
  const stored = storedCarriers(sf, checker, owned);
  const floating = floatingPromises(sf, checker, new Set(), owned, stored);
  return [...stored.found, ...floating].map((d) => `${d.code}@${d.at} ${d.message}`).sort();
};
/** What each `U` keeps, read in the order given, with one reader of a fresh program. */
const keeps = (source: string, order: readonly number[]): number[] => {
  const { sf, checker } = programOf(source);
  const kinds = carrierKinds(checker);
  const out: number[] = [];
  for (const i of order) {
    const alias = sf.statements.find((s) => ts.isTypeAliasDeclaration(s) && s.name.text === `U${i}`);
    if (alias === undefined || !ts.isTypeAliasDeclaration(alias)) throw new Error(`no U${i}`);
    out[i] =
      kinds.kept(checker.getTypeFromTypeNode(alias.type)) * 8 + kinds.direct(checker.getTypeFromTypeNode(alias.type));
  }
  return out;
};

describe("the walks over types end on any recursive shape", () => {
  test("for any generated program of recursive declarations, the check ends and gives the same result twice", () => {
    fc.assert(
      fc.property(program, (source) => {
        expect(judge(source), source).toEqual(judge(source));
      }),
      { seed: SEED, numRuns: 40 },
    );
  });

  test("for any generated program, what a type keeps is the same whichever order its types are read in", () => {
    fc.assert(
      fc.property(program, (source) => {
        expect(keeps(source, [0, 1, 2]), source).toEqual(keeps(source, [2, 1, 0]));
      }),
      { seed: SEED, numRuns: 40 },
    );
  });
});
