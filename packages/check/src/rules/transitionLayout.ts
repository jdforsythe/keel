import { type Expression, Visitor } from "oxc-parser";
import { findingAt } from "../internal/findingAt.ts";
import { isAppPath } from "../internal/isAppPath.ts";
import { str } from "../internal/str.ts";
import type { Finding } from "../types/Finding.ts";
import type { RuleDef } from "../types/RuleDef.ts";

/** The props a `transition` may list (k.aria Motion): the compositor's and the paint props. */
const MAY = new Set(["opacity", "shift", "scale", "rotate", "bg", "fg", "shadow", "radius", "border"]);

/** The string elements of a `props: [...]` property of an object literal, each with its offset. */
function listed(e: Expression): { name: string; at: number }[] {
  if (e.type !== "ObjectExpression") return [];
  for (const p of e.properties) {
    if (p.type !== "Property" || p.computed) continue;
    const key = p.key.type === "Identifier" ? p.key.name : p.key.type === "Literal" ? String(p.key.value) : "";
    if (key !== "props" || p.value.type !== "ArrayExpression") continue;
    return p.value.elements.flatMap((el) =>
      el !== null && el.type === "Literal" && typeof el.value === "string" ? [{ name: el.value, at: el.start }] : [],
    );
  }
  return [];
}

/**
 * E1827 (k.aria Rules): a literal `transition={{ props: [...] }}` entry outside the nine props a transition may list,
 * one finding at each such entry naming it; each frame of such a transition lays out the page. A type error too.
 * No fix: animate `shift` or `scale` instead.
 */
export const transitionLayout: RuleDef = {
  code: "E1827",
  message: (f) => `transition on ${str(f.data, "prop")} lays out the page each frame; animate shift or scale`,
  see: "k.aria",
  check: ({ file, ast }) => {
    if (!isAppPath(file.path) || !file.source.includes("transition")) return [];
    const out: Finding[] = [];
    new Visitor({
      JSXAttribute: (n) => {
        if (n.name.type !== "JSXIdentifier" || n.name.name !== "transition") return;
        const v = n.value;
        if (v === null || v.type !== "JSXExpressionContainer" || v.expression.type === "JSXEmptyExpression") return;
        for (const p of listed(v.expression))
          if (!MAY.has(p.name)) out.push(findingAt(file, p.at, { prop: p.name.slice(0, 40) }));
      },
    }).visit(ast);
    return out;
  },
};
