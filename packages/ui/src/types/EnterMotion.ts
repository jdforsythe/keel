import type { TokenName } from "./TokenName.ts";

/**
 * `enter={{ name, duration, ease, delay?, stagger? }}` (k.runtime Motion): the keyframes an element plays when an op
 * inserts it after the first render; `stagger`, a `motion` token, spaces the rows one commit inserts into a `For`.
 */
export type EnterMotion = {
  readonly name: TokenName;
  readonly duration: TokenName;
  readonly ease: TokenName;
  readonly delay?: TokenName;
  readonly stagger?: TokenName;
};
