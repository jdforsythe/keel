// Shared helpers for the Motion check conformance (not a test file). Public API only. Seed 1337.
// `keel check` over source text through the library `check()`, as token-names-e1801.test.ts does: the project's tokens reach it as `artifacts: { tokens }`.
import { check } from "@keel/check";
import { defineTokens } from "@keel/ui";
import { brandTokens } from "@keel/ui/brand";
import { SEED, one } from "./support.ts";

export { SEED, one };
export type Loose = Readonly<Record<string, unknown>>;

/** `brandTokens` with `extra` groups merged over it, written through JSON so the fixture type-checks before `Tokens` names the motion groups. */
export const tokensWith = (extra: Loose) => defineTokens(JSON.parse(JSON.stringify({ ...brandTokens, ...extra })));

const HEAD =
  "import { Box, Text } from '@keel/ui'\nimport { signal } from '@keel/reactive'\nconst stopped = signal(false)\n";
export const page = (jsx: string): string => `${HEAD}export default function C() { return ${jsx} }\n`;

export const diagnosticsOf = (source: string, tokens: ReturnType<typeof tokensWith> | undefined, code: string) =>
  check(
    one(source),
    tokens === undefined ? { types: false } : { types: false, artifacts: { tokens } },
  ).diagnostics.filter((d) => d.code === code);
