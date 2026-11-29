import type { MotionLiteral } from "../../types/MotionLiteral.ts";
import { durationMs } from "./durationMs.ts";
import { tokenVariants } from "./tokenVariants.ts";

/** The props that move an element (k.motion-rules Checks). */
const MOVES = ["shift", "scale", "rotate"];

const isRec = (v: unknown): v is Readonly<Record<string, unknown>> => typeof v === "object" && v !== null;

/**
 * E1829's judgement of one `transition` value (k.motion-rules Checks): its first prop of `shift`, `scale` and `rotate`, the
 * `reduced` value it moves for and its `duration`, when that duration's `reduced` is above `0ms` at the base values
 * or, first such, under a theme; else `undefined`.
 */
export function reducedOf(
  tokens: Readonly<Record<string, unknown>>,
  t: MotionLiteral,
): Readonly<Record<string, string>> | undefined {
  const props = t.props;
  if (!Array.isArray(props)) return undefined;
  const prop = props.find((p) => MOVES.includes(p));
  if (prop === undefined) return undefined;
  for (const set of tokenVariants(tokens)) {
    const reduced = durationMs(set, t.duration, true);
    if (reduced === undefined || reduced <= 0) continue;
    const motion = Reflect.get(Object(set.motion), String(t.duration));
    const text = isRec(motion) ? String(motion.reduced) : `${reduced}ms`;
    return { prop, reduced: text, duration: String(t.duration).slice(0, 40) };
  }
  return undefined;
}
