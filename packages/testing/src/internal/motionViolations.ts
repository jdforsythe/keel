import { type MotionLiteral, motionFindings } from "@keel/check";
import { pausable } from "@keel/runtime-dom/internal";
import type { BaseRole, Tokens } from "@keel/ui";
import type { Violation } from "./Violation.ts";
import { motionOfClass } from "./motionOfClass.ts";
import { where } from "./where.ts";

/** Role class -> `base` role (k.ui Base), whose set's `animate` and `transition` sit on that class. */
const ROLES: Readonly<Record<string, BaseRole>> = {
  "k-heading": "heading",
  "k-link": "link",
  "k-button": "button",
  "k-control": "control",
  "k-label": "label",
  "k-error": "fieldError",
  "k-summary": "summary",
};

/** A set's motion prop as literal fields. */
function literal(v: unknown): MotionLiteral | undefined {
  if (typeof v !== "object" || v === null) return undefined;
  const out: Record<string, string | number | readonly string[]> = {};
  for (const [k, x] of Object.entries(v)) {
    if (typeof x === "string" || typeof x === "number") out[k] = x;
    else if (Array.isArray(x)) out[k] = x.filter((i): i is string => typeof i === "string");
  }
  return out;
}

/**
 * E1828, E1829 and E1830 at render (k.motion-rules Checks): each element's `animate` and `transition` read back from its
 * motion classes (`motionOfClass`), its own or a look's, else its role's `base` set's (the `keel.base` layer is under every class), judged as `keel check` judges a literal; `paused` counts as
 * bound when `@keel/ui` marked the element `pausable`. One violation per element and code, with `keel check`'s message.
 */
export function motionViolations(root: Element, tokens: Tokens): Violation[] {
  const out: Violation[] = [];
  for (const el of [root, ...Array.from(root.querySelectorAll("[class]"))]) {
    let animate: MotionLiteral | undefined;
    let transition: MotionLiteral | undefined;
    for (const c of el.classList) {
      const m = motionOfClass(tokens, c);
      if (m?.kind === "animate") animate = m.value;
      else if (m?.kind === "transition") transition = m.value;
    }
    for (const c of el.classList) {
      const role = ROLES[c];
      const set = role === undefined ? undefined : tokens.base?.[role];
      animate ??= literal(set?.animate);
      transition ??= literal(set?.transition);
    }
    if (animate === undefined && transition === undefined) continue;
    const use = {
      pausedBound: pausable().has(el),
      ...(animate === undefined ? {} : { animate }),
      ...(transition === undefined ? {} : { transition }),
    };
    for (const f of motionFindings(tokens, use))
      out.push({ rule: f.code, element: el.id, at: where(el), help: f.message });
  }
  return out;
}
