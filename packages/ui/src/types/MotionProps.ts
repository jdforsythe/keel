import type { Computed } from "@keel/reactive";
import type { Animate } from "./Animate.ts";
import type { EnterMotion } from "./EnterMotion.ts";
import type { ExitMotion } from "./ExitMotion.ts";
import type { Transition } from "./Transition.ts";

/**
 * The motion props of a base element or `Part` (k.aria Motion): `transition`, `animate`, `enter`, `exit`, `paused`
 * (a signal or computed: true pauses the animation) and `share`, the name a page transition morphs it by (k.head).
 */
export type MotionProps = {
  readonly transition?: Transition;
  readonly animate?: Animate;
  readonly enter?: EnterMotion;
  readonly exit?: ExitMotion;
  readonly paused?: Computed<boolean> | boolean;
  readonly share?: string | Computed<string>;
};
