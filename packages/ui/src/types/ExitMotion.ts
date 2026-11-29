import type { TokenName } from "./TokenName.ts";

/** `exit={{ name, duration, ease, delay? }}` (k.runtime Motion): the keyframes a removed root element plays, inert. */
export type ExitMotion = {
  readonly name: TokenName;
  readonly duration: TokenName;
  readonly ease: TokenName;
  readonly delay?: TokenName;
};
