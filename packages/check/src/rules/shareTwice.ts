import { type JSXAttribute, type JSXOpeningElement, Visitor } from "oxc-parser";
import { findingAt } from "../internal/findingAt.ts";
import { isAppPath } from "../internal/isAppPath.ts";
import { str } from "../internal/str.ts";
import type { Finding } from "../types/Finding.ts";
import type { RuleDef } from "../types/RuleDef.ts";

/** A JSX attribute's string literal value (`a="x"` or `a={"x"}`), else `null`. */
function literal(a: JSXAttribute): string | null {
  const v = a.value;
  if (v === null) return null;
  if (v.type === "Literal") return typeof v.value === "string" ? v.value : null;
  if (v.type === "JSXExpressionContainer" && v.expression.type === "Literal" && typeof v.expression.value === "string")
    return v.expression.value;
  return null;
}

/** The literal value of attribute `name` on `el`, with the attribute. */
function attr(el: JSXOpeningElement, name: string): { value: string; at: number } | null {
  for (const a of el.attributes) {
    if (a.type !== "JSXAttribute" || a.name.type !== "JSXIdentifier" || a.name.name !== name) continue;
    const value = literal(a);
    return value === null ? null : { value, at: a.start };
  }
  return null;
}

/**
 * E1831 (k.head Page transitions) at `keel check`: two elements of one file whose `share` is the same string literal,
 * at the second's `share`, naming each element's literal `id` (else `?`). A page transition can morph one element
 * per value; at run time the dev runtime and the harness judge the rest.
 */
export const shareTwice: RuleDef = {
  code: "E1831",
  message: (f) =>
    `share "${str(f.data, "share")}" on two elements: ${str(f.data, "first")}, ${str(f.data, "second")}; give each its own value`,
  see: "k.head",
  check: ({ file, ast }) => {
    if (!isAppPath(file.path) || !file.source.includes("share")) return [];
    const out: Finding[] = [];
    const seen = new Map<string, string>();
    new Visitor({
      JSXOpeningElement: (n) => {
        const share = attr(n, "share");
        if (share === null) return;
        const id = attr(n, "id")?.value.slice(0, 40) ?? "?";
        const first = seen.get(share.value);
        if (first === undefined) seen.set(share.value, id);
        else out.push(findingAt(file, share.at, { share: share.value.slice(0, 64), first, second: id }));
      },
    }).visit(ast);
    return out;
  },
};
