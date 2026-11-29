import { type MotionLiteral, motionFindings } from "@keel/check";
import { pausable } from "@keel/runtime-dom/internal";
import type { Tokens } from "@keel/ui";
import type { Violation } from "./Violation.ts";
import { motionOfClass } from "./motionOfClass.ts";
import { where } from "./where.ts";

/**
 * E1828, E1829 and E1830 at render (k.motion Checks): each element's `animate` and `transition` read back from its
 * motion classes (`motionOfClass`), its own or a look's, judged as `keel check` judges a literal; `paused` counts as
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
