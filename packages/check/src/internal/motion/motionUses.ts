import { type Expression, type Program, Visitor } from "oxc-parser";
import type { MotionLiteral } from "../../types/MotionLiteral.ts";
import type { MotionUse } from "../../types/MotionUse.ts";

/** An object literal's fields of the three kinds, or `undefined` when it is no object literal. */
function literal(e: Expression): MotionLiteral | undefined {
  if (e.type !== "ObjectExpression") return undefined;
  const out: Record<string, string | number | readonly string[]> = {};
  for (const p of e.properties) {
    if (p.type !== "Property" || p.computed) continue;
    const key = p.key.type === "Identifier" ? p.key.name : p.key.type === "Literal" ? String(p.key.value) : "";
    const v = p.value;
    if (v.type === "Literal" && (typeof v.value === "string" || typeof v.value === "number")) out[key] = v.value;
    else if (v.type === "ArrayExpression")
      out[key] = v.elements.flatMap((el) =>
        el !== null && el.type === "Literal" && typeof el.value === "string" ? [el.value] : [],
      );
  }
  return out;
}

/**
 * Each JSX element writing `animate` or `transition` as an object literal, or a literal `look` (k.motion-rules Checks),
 * with whether it binds `paused`, in source order.
 */
export function motionUses(ast: Program): MotionUse[] {
  const out: MotionUse[] = [];
  new Visitor({
    JSXOpeningElement: (n) => {
      let animate: MotionLiteral | undefined;
      let transition: MotionLiteral | undefined;
      let pausedBound = false;
      let look: string | undefined;
      let at = n.start;
      for (const a of n.attributes) {
        if (a.type !== "JSXAttribute" || a.name.type !== "JSXIdentifier") continue;
        const v = a.value;
        const e =
          v !== null && v.type === "JSXExpressionContainer" && v.expression.type !== "JSXEmptyExpression"
            ? v.expression
            : null;
        if (a.name.name === "paused") pausedBound = e !== null && e.type !== "Literal";
        if (a.name.name === "look" && v !== null && v.type === "Literal" && typeof v.value === "string") look = v.value;
        if (e === null) continue;
        if (a.name.name === "animate") {
          animate = literal(e);
          at = a.start;
        } else if (a.name.name === "transition") transition = literal(e);
      }
      if (animate !== undefined || transition !== undefined || look !== undefined)
        out.push({ at, animate, transition, pausedBound, look });
    },
  }).visit(ast);
  return out;
}
