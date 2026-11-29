import type { MotionLiteral } from "../../types/MotionLiteral.ts";
import { durationMs } from "./durationMs.ts";
import { tokenVariants } from "./tokenVariants.ts";

/** WCAG 2.2.2's bound: motion that plays longer needs a pause (k.motion-rules Checks). */
const LIMIT_MS = 5000;

/**
 * E1828's judgement of one `animate` value (k.motion-rules Checks), whatever binds `paused`: its `name` and, when it ends,
 * the `seconds` it plays, when it has no `timeline` and plays over 5 s (`'infinite'`, or `delay + iterations ×
 * duration` over 5,000 ms at full values, at the base values or under any theme); else `undefined`.
 */
export function endlessOf(
  tokens: Readonly<Record<string, unknown>>,
  a: MotionLiteral,
): Readonly<Record<string, string>> | undefined {
  if (a.timeline !== undefined) return undefined;
  const name = String(a.name ?? "").slice(0, 40);
  if (a.iterations === "infinite") return { name };
  const n = a.iterations === undefined ? 1 : a.iterations;
  if (typeof n !== "number") return undefined;
  let total = 0;
  for (const set of tokenVariants(tokens)) {
    const each = durationMs(set, a.duration);
    const delay = a.delay === undefined ? 0 : durationMs(set, a.delay);
    if (each !== undefined && delay !== undefined) total = Math.max(total, delay + n * each);
  }
  return total > LIMIT_MS ? { name, seconds: String(Math.round(total / 100) / 10) } : undefined;
}
