import { pausable } from "@keel/runtime-dom/internal";
import { motionOn } from "@keel/runtime-dom/motion";
import { attr } from "@keel/runtime-dom/ops";
import { USES_ENTER_EXIT } from "./USES_ENTER_EXIT.ts";
import { USES_MOTION } from "./USES_MOTION.ts";
import { USES_VIEW } from "./USES_VIEW.ts";
import { bound } from "./bound.ts";
import { classesOf } from "./classesOf.ts";
import { holdsReadable } from "./holdsReadable.ts";
import { isDynamic } from "./isDynamic.ts";
import { isReadable } from "./isReadable.ts";
import { readToken } from "./readToken.ts";
import { styleProps } from "./styleProps.ts";

/** A `share` value (k.head Page transitions): a letter, then up to 63 letters, digits, `.` and `-`; else none. */
const SHARE = /^[a-z][A-Za-z0-9.-]{0,63}$/;
const shareOf = (v: unknown): string | null => {
  const s = readToken(v);
  return s !== undefined && SHARE.test(s) ? s : null;
};
/** An `enter` or `exit` class turns on the runtime's enter and exit (k.runtime Motion). */
const MOVES = /(^| )k-(enter|exit)-/;
const classes = (c: string): string => {
  if (USES_ENTER_EXIT && MOVES.test(c)) motionOn();
  return c;
};

/**
 * Set `el`'s `data-k-share` from `share` (read on each render), and `el`'s class list from its style props, after its `role` class (`k-button`, `k-control`, k.ui Base) when it has one. Static props set it once; dynamic ones bind one `attr`
 * effect on `class` that switches classes; a signal or computed among them marks `el` bound (rfc:0067), a getter
 * alone does not (a compiled expression may be static). A `paused` that can change marks `el` `pausable`. Never
 * writes a `style` attribute.
 */
export function applyStyle(el: Element, props: Readonly<Record<string, unknown>>, role?: string): void {
  const lead = role === undefined ? [] : [role];
  // A `paused` that can change is the pause control E1828 asks for (k.motion-rules Checks); the render check reads the mark.
  if (USES_MOTION && (isReadable(props.paused) || Object.getOwnPropertyDescriptor(props, "paused")?.get !== undefined))
    pausable().add(el);
  if (USES_VIEW) {
    const share = props.share;
    if (isReadable(share)) attr(el, "data-k-share", () => shareOf(share));
    else if (share !== undefined) {
      const v = shareOf(share);
      if (v !== null) el.setAttribute("data-k-share", v);
    }
  }
  if (isDynamic(props)) {
    attr(el, "class", () => {
      // Read in the binding, so a getter's reads track here and not in the render around it.
      if ([...styleProps, "states", "paused"].some((k) => holdsReadable(props[k]))) bound(el);
      const c = classes([...lead, ...classesOf(props)].join(" "));
      return c === "" ? null : c;
    });
    return;
  }
  const c = classes([...lead, ...classesOf(props)].join(" "));
  if (c !== "") el.setAttribute("class", c);
}
