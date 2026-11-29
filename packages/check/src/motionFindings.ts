import { endlessOf } from "./internal/motion/endlessOf.ts";
import { flashOf } from "./internal/motion/flashOf.ts";
import { motionMessages } from "./internal/motion/motionMessages.ts";
import { reducedOf } from "./internal/motion/reducedOf.ts";
import type { MotionLiteral } from "./types/MotionLiteral.ts";

/**
 * The motion checks of k.motion-rules Checks over one element's motion values, as the render check reads them from its
 * classes (`@keel/testing`): E1828 for an `animate` over 5 s when `pausedBound` is false, E1829 for a `transition`
 * that moves under reduced motion, E1830 for an `animate` that flashes; each with `keel check`'s message.
 */
export function motionFindings(
  tokens: Readonly<Record<string, unknown>>,
  use: { readonly animate?: MotionLiteral; readonly transition?: MotionLiteral; readonly pausedBound: boolean },
): { readonly code: "E1828" | "E1829" | "E1830"; readonly message: string }[] {
  const out: { code: "E1828" | "E1829" | "E1830"; message: string }[] = [];
  const { animate, transition } = use;
  const endless = animate === undefined || use.pausedBound ? undefined : endlessOf(tokens, animate);
  if (endless !== undefined) out.push({ code: "E1828", message: motionMessages.E1828(endless) });
  const reduced = transition === undefined ? undefined : reducedOf(tokens, transition);
  if (reduced !== undefined) out.push({ code: "E1829", message: motionMessages.E1829(reduced) });
  const flash = animate === undefined ? undefined : flashOf(tokens, animate);
  if (flash !== undefined) out.push({ code: "E1830", message: motionMessages.E1830(flash) });
  return out;
}
