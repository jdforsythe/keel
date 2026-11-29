import { varName } from "../internal/varName.ts";
import type { MotionValue } from "../types/MotionValue.ts";

const SAFE = /^[0-9.]+m?s$/;

/**
 * A `motion` group's custom properties (k.compiler Motion CSS): each token's value, or a pair's `full`, and under
 * reduced motion its `reduced`, `0ms` for a single value. `valueForms` admitted each value, so each is a duration.
 */
export function motionValues(motion: Readonly<Record<string, MotionValue>> | undefined): {
  full: [string, string][];
  reduced: [string, string][];
} {
  const full: [string, string][] = [];
  const reduced: [string, string][] = [];
  for (const [name, v] of Object.entries(motion ?? {})) {
    const n = varName("motion", name);
    const [f, r] = typeof v === "string" ? [v, "0ms"] : [v.full, v.reduced];
    if (!SAFE.test(f) || !SAFE.test(r)) continue;
    full.push([n, f]);
    reduced.push([n, r]);
  }
  return { full, reduced };
}
