import type { MotionLiteral } from "./MotionLiteral.ts";

/** One element's motion props as `keel check` reads them: literal `animate` and `transition`, and `paused`. */
export type MotionUse = {
  /** The `animate` attribute's offset, else the element's. */
  readonly at: number;
  readonly animate: MotionLiteral | undefined;
  readonly transition: MotionLiteral | undefined;
  /** Whether `paused` is bound to a value that can change (any expression but a literal). */
  readonly pausedBound: boolean;
};
