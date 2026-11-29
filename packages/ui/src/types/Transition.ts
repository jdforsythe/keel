import type { TokenName } from "./TokenName.ts";
import type { TransitionProp } from "./TransitionProp.ts";

/**
 * `transition={{ props, duration, ease, delay? }}` (k.aria Motion): the listed props animate whenever their value
 * changes; `duration` and `delay` name `motion` tokens, `ease` an `ease` token.
 */
export type Transition = {
  readonly props: readonly TransitionProp[];
  readonly duration: TokenName;
  readonly ease: TokenName;
  readonly delay?: TokenName;
};
