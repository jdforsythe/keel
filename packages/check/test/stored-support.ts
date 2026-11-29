// Helpers of the k.stored and k.given tests (not a test file): a project of one module, and a TypeScript program over one source text.
import ts from "typescript";
import { check } from "../src/index.ts";

export const SEED = 1337;
export const R = "Result<number, KeelError<'m.t', null>>";
/** What the fixtures declare: `save`, `rr` and its `async` twin `prr`, and `use`, which takes `unknown`. */
export const HEAD = `import type { KeelError, Result } from '@keel/schema'
declare const save: () => Promise<void>
declare const rr: () => ${R}
declare const prr: () => Promise<${R}>
declare const use: (n: unknown) => void
`;
const MANIFEST = {
  path: "modules/m/module.ts",
  source:
    "import { module } from '@keel/compiler'\nexport default module({ id: 'm', deps: [], capabilities: [], public: { exports: [] } })\n",
};
/** `HEAD`, `head`, then `body` as the statements of an exported `async function f()`. */
export const inFn = (body: string, head = ""): string =>
  `${HEAD}${head}export async function f() {\n  ${body.split("\n").join("\n  ")}\n}\n`;
/** `HEAD`, then `body` at the module's top level. */
export const top = (body: string, head = ""): string => `${HEAD}${head}${body}\n`;

/** The E1456 and E1453 of `source` at `modules/m/a.ts`: code, message, and the source text at the position up to the line's end. */
export const judged = (source: string, path = "modules/m/a.ts") => {
  const lines = source.split("\n");
  return check([MANIFEST, { path, source }], {})
    .diagnostics.filter((d) => d.path === path && (d.code === "E1456" || d.code === "E1453"))
    .map((d) => ({ code: d.code, message: d.message, at: (lines[d.line - 1] ?? "").slice(d.col - 1), fix: d.fix }));
};
/** The E1751 of `source`: a fixture that does not compile proves nothing. */
export const errors = (source: string, path = "modules/m/a.ts"): string[] =>
  check([MANIFEST, { path, source }], {})
    .diagnostics.filter((d) => d.code === "E1751")
    .map((d) => d.message);

/** A program over `source` alone, with the default library, and its file. */
export const programOf = (source: string): { readonly sf: ts.SourceFile; readonly checker: ts.TypeChecker } => {
  const name = "/virtual/a.ts";
  const options: ts.CompilerOptions = { strict: true, target: ts.ScriptTarget.ES2022, noEmit: true };
  const host = ts.createCompilerHost(options);
  const read = host.getSourceFile.bind(host);
  host.getSourceFile = (file, languageVersion) =>
    file === name ? ts.createSourceFile(name, source, languageVersion, true) : read(file, languageVersion);
  const exists = host.fileExists.bind(host);
  host.fileExists = (file) => file === name || exists(file);
  const program = ts.createProgram([name], options, host);
  const sf = program.getSourceFile(name);
  if (sf === undefined) throw new Error("no source file");
  return { sf, checker: program.getTypeChecker() };
};
/** The type of the alias `name` declared in `sf`. */
export const typeNamed = (sf: ts.SourceFile, checker: ts.TypeChecker, name: string): ts.Type => {
  const found = sf.statements.find((s) => ts.isTypeAliasDeclaration(s) && s.name.text === name);
  if (found === undefined || !ts.isTypeAliasDeclaration(found)) throw new Error(`no type ${name}`);
  return checker.getTypeFromTypeNode(found.type);
};
