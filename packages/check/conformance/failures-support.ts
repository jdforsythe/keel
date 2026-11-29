// Fixture helpers for the k.failures check suites (not a test file). Public API only. Seed 1337 for every property.
import { check } from "@keel/check";
import type { Files } from "./support.ts";

export { SEED } from "./support.ts";
export type { Files };
export const PATH = "modules/m/a.server.ts";
export const MSG = "promise not awaited, returned or passed on";
/** k.floating 3: the message of an `async` function dropped where no listener and no timer takes it. */
export const DROPPED = "async function given where its promise is dropped: await the calls, or take a Handler";
/** k.floating 3: the message at a listener (a listener type, an `on…` property, `handleEvent`). */
export const LISTENER = "async listener drops its promise: use a Handler (JSX, on), or out.task in hostCode";
export const HEAD = `import type { KeelError, Result } from '@keel/schema'
declare const save: () => Promise<void>
declare const later: () => Promise<void>
declare const load: () => Promise<Result<number, KeelError>>
declare const use: (p: unknown) => void
declare const report: (e: unknown) => void
`;
export const file = (path: string, source: string): Files[number] => ({ path, source });
export const manifest = (): Files[number] =>
  file(
    "modules/m/module.ts",
    "import { module } from '@keel/compiler'\nexport default module({ id: 'm', deps: [], capabilities: [], public: { exports: [] } })\n",
  );
/** `HEAD` and `body` as the statements of `async function f()`. */
export const inAsync = (body: string): string => `${HEAD}export async function f() {\n  ${body}\n}\n`;
export const diagsOf = (files: Files) => check(files, {}).diagnostics;
export const of = <T extends { code: string }>(ds: readonly T[], code: string): T[] =>
  ds.filter((d) => d.code === code);
/** The line and column of the first occurrence of `needle` on or after line `from` (1-based). */
export const at = (source: string, needle: string, from = 1): { line: number; col: number } => {
  const lines = source.split("\n");
  const i = lines.findIndex((l, n) => n >= from - 1 && l.includes(needle));
  return { line: i + 1, col: (lines[i] ?? "").indexOf(needle) + 1 };
};
/** One file at `modules/m/<name>` beside its module manifest. */
export const project = (source: string, path = PATH): Files => [manifest(), file(path, source)];
