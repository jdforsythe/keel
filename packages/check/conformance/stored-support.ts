// Fixture helpers for the k.stored and k.given check suites (not a test file). Public API only. Seed 1337 for every property.
// Built on failures-support.ts: the same `check` call, module manifest and position reader.
import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { expect } from "vitest";
import { type Files, at, diagsOf, file, manifest } from "./failures-support.ts";

export { SEED } from "./support.ts";
export type { Files };
export { file, manifest };

/** k.stored Refusals and k.given Lost and Parameters: each refusal's message, whole. */
export const STORED = "promise stored, never awaited: await it, return it or give it to an owner";
export const NOT_READ = "Result's failure not read: return r, or use r.error";
export const STATEMENT = "promise not awaited, returned or passed on";
export const DISCARDED = "Result discarded: narrow on r.ok and handle r.error";
export const TESTED = "promise tested, not awaited: const p = f(); if (p) await p";
export const EXPORTED = "promise exported, never awaited here: export a function that returns it";
export const RESULT_EXPORTED = "Result exported, failure not read here: export a function that returns it";
export const LOST = "promise given where its type is lost: await it, or type the parameter as a promise";
export const RESULT_LOST = "Result given where its type is lost: read its error, or type the parameter as a Result";
/** k.given Lost: a value returned, or stored in a name or property, whose written type keeps none. */
export const RETURNED_LOST = "promise returned where its type is lost: await it, or type the return as a promise";
export const RESULT_RETURNED_LOST =
  "Result returned where its type is lost: read its error, or type the return as a Result";
export const STORED_LOST = "promise stored where its type is lost: await it, or type the name as a promise";
export const RESULT_STORED_LOST = "Result stored where its type is lost: read its error, or type the name as a Result";
export const PARAMETER = "promise parameter never awaited: await it or return it, or take only what is read";
export const RESULT_PARAMETER = "Result parameter not read: read its error or return it, or take only what is read";
/** k.floating 3: the three messages of a dropped `async` function, by where it is given. */
export const LISTENER = "async listener drops its promise: use a Handler (JSX, on), or out.task in hostCode";
export const TIMER = "async function given to a timer: await ctx.clock.after(ms, signal) in a task, or out.task";
export const DROPPED_FN = "async function given where its promise is dropped: await the calls, or take a Handler";

export const A = "modules/m/a.ts";
/** The clauses' type of a `Result`. */
export const R = "Result<number, KeelError<'m.t', null>>";
/** What the clauses declare: `save`, `rr` and its `async` twin `prr`, `use`, `el`; `alive` is the filter k.stored's cycle names. */
export const HEAD = `import type { KeelError, Result } from '@keel/schema'
declare const save: () => Promise<void>
declare const rr: () => ${R}
declare const prr: () => Promise<${R}>
declare const use: (n: unknown) => void
declare const el: HTMLElement
declare const alive: (p: Promise<void>) => boolean
`;
const HEAD_LINES = HEAD.split("\n").length;
export const SIGNAL = "import { signal } from '@keel/reactive'\n";

const indent = (body: string): string => body.split("\n").join("\n  ");
/** `HEAD`, `head`, then `body` as the statements of an exported `async function f()`: a function that is used. */
export const inFn = (body: string, head = ""): string =>
  `${HEAD}${head}export async function f() {\n  ${indent(body)}\n}\n`;
/** `HEAD`, then `body` as the module's top-level statements. */
export const top = (body: string, head = ""): string => `${HEAD}${head}${body}\n`;
/** The module manifest, `extra`, and `source` at `path` (the file a `Want` reads when it names none). */
export const proj = (source: string, path = A, extra: Files = []): Files => [manifest(), ...extra, file(path, source)];

export interface Want {
  code: "E1456" | "E1453";
  /** Text whose first character is the diagnostic's position: its first occurrence after the declarations of `HEAD`. */
  at: string;
  /** The whole message, where the clause states it. */
  message?: string;
  /** The file, the project's last when absent. */
  path?: string;
}
export const want = (code: Want["code"], where: string, message?: string, path?: string): Want => ({
  code,
  at: where,
  ...(message === undefined ? {} : { message }),
  ...(path === undefined ? {} : { path }),
});

/** Every E1456 and E1453 of the project. */
export const judged = (files: Files) => diagsOf(files).filter((d) => d.code === "E1456" || d.code === "E1453");
const key = (d: { code: string; path: string; line: number; col: number }): string =>
  `${d.path}:${String(d.line).padStart(5, "0")}:${String(d.col).padStart(5, "0")} ${d.code}`;
const sourceOf = (files: Files, path: string): string => files.find((f) => f.path === path)?.source ?? "";

/** The fixture is TypeScript that compiles: no E1751 in the project, so a verdict never rests on a mistyped fixture. */
export const expectCompiles = (files: Files, label = ""): void => {
  expect(
    diagsOf(files)
      .filter((d) => d.code === "E1751")
      .map((d) => `${d.path}:${d.line} ${d.message}`),
    `${label} fixture compiles`,
  ).toEqual([]);
};

/** The E1456 and E1453 of `files` are exactly `wants`: code, file, line and column each, and the message where one is named. */
export const expectDiags = (files: Files, wants: readonly Want[], label = ""): void => {
  const got = judged(files);
  const last = files[files.length - 1]?.path ?? A;
  const expected = wants.map((w) => {
    const path = w.path ?? last;
    const source = sourceOf(files, path);
    const pos = at(source, w.at, source.startsWith(HEAD) ? HEAD_LINES : 1);
    expect(pos.line, `fixture: no \`${w.at}\` in ${path}`).toBeGreaterThan(0);
    return { want: w, id: key({ code: w.code, path, line: pos.line, col: pos.col }) };
  });
  expect(got.map(key).sort(), label).toEqual(expected.map((e) => e.id).sort());
  for (const e of expected) {
    if (e.want.message === undefined) continue;
    expect(got.find((d) => key(d) === e.id)?.message, `${label} message at \`${e.want.at}\``).toBe(e.want.message);
  }
  for (const d of got) expect(d.fix, `${label} no fix is offered`).toBeUndefined();
  expectCompiles(files, label);
};
/** No E1456 and no E1453 in the project. */
export const expectNone = (files: Files, label = ""): void => {
  expect(judged(files).map(key), label).toEqual([]);
  expectCompiles(files, label);
};

/** Names a property may give a place: no keyword, none the fixtures declare. */
export const TAKEN: readonly string[] = [
  "save",
  "rr",
  "prr",
  "use",
  "el",
  "alive",
  "f",
  "keep",
  "void",
  "await",
  "async",
  "const",
  "let",
  "var",
  "new",
  "for",
  "of",
  "in",
  "if",
  "do",
  "try",
  "this",
  "null",
  "true",
  "false",
  "type",
  "from",
  "enum",
  "case",
  "else",
  "with",
  "yield",
  "return",
  "typeof",
  "delete",
  "export",
  "import",
  "class",
  "super",
  "while",
  "break",
  "throw",
  "static",
  "public",
  "declare",
  "function",
  "default",
  "get",
  "set",
  "as",
  "is",
  "any",
  "never",
  "object",
  "string",
  "number",
  "symbol",
  "unknown",
  "boolean",
  "bigint",
  "name",
  "length",
  "top",
  "self",
  "status",
  "event",
  "parent",
  "origin",
  "close",
  "open",
  "stop",
  "find",
  "print",
  "alert",
  "blur",
  "focus",
  "frames",
  "history",
  "screen",
  "window",
  "document",
  "location",
  "module",
  "require",
  "exports",
  "global",
  "process",
  "package",
  "private",
  "protected",
  "interface",
  "implements",
  "abstract",
  "readonly",
  "async",
  "undefined",
  "infer",
  "keyof",
  "unique",
  "satisfies",
  "using",
  "out",
  "accessor",
  "asserts",
  "override",
  "namespace",
  "constructor",
];

/**
 * A project on disk, so the type pass resolves what `node_modules` holds: `files` and `installed` (an npm package's
 * `package.json` and `.d.ts` among them) are written under a fresh folder, and each kernel package in `kernel`
 * (`reactive` for `@keel/reactive`) is linked to its folder in this repository. Returns the folder, for `check`'s `root`.
 * Each folder is removed by `removeOnDisk`, which a suite calls in `afterAll`.
 */
const disks: string[] = [];
export const onDisk = (files: Files, installed: Files = [], kernel: readonly string[] = []): string => {
  const root = realpathSync(mkdtempSync(join(tmpdir(), "keel-conformance-disk-")));
  disks.push(root);
  const put = (path: string, text: string): void => {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), text);
  };
  put("package.json", '{"name":"p","private":true,"type":"module"}\n');
  for (const f of [...installed, ...files]) put(f.path, f.source);
  if (kernel.length > 0) mkdirSync(join(root, "node_modules/@keel"), { recursive: true });
  for (const k of kernel)
    symlinkSync(realpathSync(new URL(`../../${k}`, import.meta.url)), join(root, "node_modules/@keel", k));
  return root;
};
export const removeOnDisk = (): void => {
  for (const root of disks.splice(0)) rmSync(root, { recursive: true, force: true });
};
