import { isRecord } from "../internal/isRecord.ts";
import { varName } from "../internal/varName.ts";
import type { Tokens } from "../types/Tokens.ts";

/** The CSS property each frame prop writes, and the group its token is read from (k.values `keyframes`). */
const FRAME: Readonly<
  Record<
    string,
    readonly [string, readonly ("color" | "overlay" | "opacity" | "shift" | "scale" | "rotate" | "shadow")[]]
  >
> = {
  opacity: ["opacity", ["opacity"]],
  shift: ["translate", ["shift"]],
  scale: ["scale", ["scale"]],
  rotate: ["rotate", ["rotate"]],
  bg: ["background-color", ["color", "overlay"]],
  fg: ["color", ["color", "overlay"]],
  shadow: ["box-shadow", ["shadow"]],
};

/** The name of keyframes `name`'s `@keyframes` rule: `k-rise`, a library's `k-acme-rise` (k.motion CSS). */
const ruleName = (name: string): string => `k-${varName("keyframes", name).slice("--k-keyframes-".length)}`;

/** Frame keys in play order: `from`, the percents ascending, `to`. */
const offset = (k: string): number => (k === "from" ? 0 : k === "to" ? 100 : Number.parseInt(k, 10));

/** One frame's declarations, each reading the custom property of the token it names. */
function frameBody(tokens: Tokens, frame: Readonly<Record<string, string>>): string {
  return Object.entries(frame)
    .flatMap(([prop, token]) => {
      const f = FRAME[prop];
      if (f === undefined) return [];
      const group = f[1].find((g) => isRecord(tokens[g]) && Object.hasOwn(tokens[g], token)) ?? f[1][0] ?? "color";
      return [`${f[0]}:var(${varName(group, token)})`];
    })
    .join(";");
}

/** The page transition's rules (k.head Page transitions), with `view.page` or `view.share` in the tokens. */
function viewRules(tokens: Tokens): string[] {
  const view = tokens.view;
  if (view === undefined) return [];
  const out: string[] = [];
  const timing = (t: { readonly duration: string; readonly ease: string }): string[] => [
    `animation-duration:var(${varName("motion", t.duration)})`,
    `animation-timing-function:var(${varName("ease", t.ease)})`,
  ];
  const named = (k: string | undefined): string[] =>
    k === undefined ? [] : [`animation-name:var(${varName("keyframes", k)})`];
  const page = view.page;
  if (page !== undefined) {
    // The router reads it to know the tokens hold `view.page`.
    out.push(":root{--k-view-page:1}");
    out.push(`::view-transition-old(root){${[...timing(page), ...named(page.out)].join(";")}}`);
    out.push(`::view-transition-new(root){${[...timing(page), ...named(page.in)].join(";")}}`);
    if (page.back !== undefined) {
      out.push(`:root:active-view-transition-type(back)::view-transition-old(root){${named(page.back.out).join(";")}}`);
      out.push(`:root:active-view-transition-type(back)::view-transition-new(root){${named(page.back.in).join(";")}}`);
    }
    out.push("@media (prefers-reduced-motion: no-preference){\n@view-transition{navigation:auto}\n}");
    out.push(
      ':root[data-k-motion="reduce"]::view-transition-group(*),:root[data-k-motion="reduce"]::view-transition-old(*),:root[data-k-motion="reduce"]::view-transition-new(*){animation:none}',
    );
  }
  if (view.share !== undefined) out.push(`::view-transition-group(*.k-share){${timing(view.share).join(";")}}`);
  return out;
}

/**
 * The keyframes' part of the CSS file (k.motion CSS): each `--k-keyframes-<k>` holding its rule's name and,
 * under reduced motion, its reduced form's or `none`; each `@keyframes k-<k>`; and the page transition's rules.
 */
export function motionRoot(tokens: Tokens): {
  full: [string, string][];
  reduced: [string, string][];
  rules: string[];
} {
  const full: [string, string][] = [];
  const reduced: [string, string][] = [];
  const rules: string[] = [];
  for (const [name, k] of Object.entries(tokens.keyframes ?? {})) {
    const n = varName("keyframes", name);
    full.push([n, ruleName(name)]);
    const r = k.reduced;
    reduced.push([n, typeof r === "string" && r !== "none" ? ruleName(r) : "none"]);
    const frames = Object.entries(k)
      .flatMap(([key, f]): [string, Readonly<Record<string, string>>][] =>
        key === "reduced" || typeof f === "string" ? [] : [[key, f]],
      )
      .sort((a, b) => offset(a[0]) - offset(b[0]));
    rules.push(`@keyframes ${ruleName(name)}{${frames.map(([key, f]) => `${key}{${frameBody(tokens, f)}}`).join("")}}`);
  }
  rules.push(...viewRules(tokens));
  return { full, reduced, rules };
}
