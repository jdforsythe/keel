// Shared helpers for the k.aria, k.values and k.compiler Motion conformance (not a test file). Public API only. Property seed: 1337.
// Tokens are written through JSON so a fixture type-checks before `Tokens` names the motion groups; when it does, a builder may pass the literals directly.
import { TokenSchema, defineTokens } from "@keel/ui";
import { brandTokens } from "@keel/ui/brand";
import { compileStyles } from "@keel/ui/css";
import { norm } from "./fixtures.ts";

export const SEED = 1337;
export type Loose = Readonly<Record<string, unknown>>;

/** `brandTokens` with the `extra` groups merged over it (a group named in `extra` is replaced whole, as a project's own `tokens.ts` would). */
export const withBrand = (extra: Loose) => defineTokens(JSON.parse(JSON.stringify({ ...brandTokens, ...extra })));

export const issuesOf = (tokens: unknown): { path: (string | number)[]; rule: string }[] | null => {
  const r = TokenSchema.parse(tokens);
  return r.ok ? null : r.error.data.issues;
};
export const accepted = (tokens: unknown): boolean => TokenSchema.parse(tokens).ok;
/** True when `TokenSchema` refuses `tokens` with rule `format` at `path` (a dotted string). */
export const refusedAt = (tokens: unknown, path: string): boolean =>
  (issuesOf(tokens) ?? []).some((i) => i.rule === "format" && i.path.join(".") === path);

/** `compileStyles` over plain-data tokens and usages; `css` is returned normalized (no space around `:{};,()`). */
export const css = (tokens: unknown, usages: readonly Loose[] = []): { classes: string[][]; css: string } => {
  const r = compileStyles(JSON.parse(JSON.stringify({ tokens, usages })));
  return { classes: r.classes, css: norm(r.css) };
};

/** The bodies of every rule in normalized `css` whose selector satisfies `pick`, with its enclosing at-rule preludes. */
export const rulesOf = (
  c: string,
  pick: (selector: string) => boolean,
): { selector: string; body: string; within: string[] }[] => {
  const out: { selector: string; body: string; within: string[] }[] = [];
  const walk = (s: string, within: string[]): void => {
    let i = 0;
    while (i < s.length) {
      const open = s.indexOf("{", i);
      if (open < 0) break;
      const prelude = s.slice(i, open).replace(/^[;}]+/, "");
      let depth = 1;
      let j = open + 1;
      while (j < s.length && depth > 0) {
        if (s[j] === "{") depth++;
        else if (s[j] === "}") depth--;
        j++;
      }
      const inner = s.slice(open + 1, j - 1);
      if (prelude.startsWith("@")) walk(inner, [...within, prelude]);
      else if (pick(prelude)) out.push({ selector: prelude, body: inner, within });
      i = j;
    }
  };
  walk(c, []);
  return out;
};
export const declares = (c: string, selector: string, decl: string): boolean =>
  rulesOf(c, (s) => s === selector).some((r) => r.body.split(";").includes(decl));
