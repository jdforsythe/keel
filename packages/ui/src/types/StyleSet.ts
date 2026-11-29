import type { PartState } from "../aria/PartState.ts";
import type { StyleProp } from "./StyleProp.ts";
import type { TransitionProp } from "./TransitionProp.ts";

type Values = { readonly [P in StyleProp]?: string | Readonly<Record<string, string>> };
type Timed = { readonly name: string; readonly duration: string; readonly ease: string; readonly delay?: string };

/**
 * A style set in `tokens.ts` (k.ui `base` and `look`): style props naming tokens (or keywords), responsive by
 * breakpoint (`{ base: '2', md: '3' }`), and `states`; and the motion props `transition` and `animate`, and in a
 * look `enter` and `exit` too, with the fields they take at a use (k.aria Motion, k.motion Animations). Token names
 * are checked when the CSS compiles (E1801).
 */
export type StyleSet = Values & {
  readonly states?: { readonly [S in PartState]?: Values };
  readonly transition?: {
    readonly props: readonly TransitionProp[];
    readonly duration: string;
    readonly ease: string;
    readonly delay?: string;
  };
  readonly animate?: Omit<Timed, "duration"> & {
    readonly duration?: string;
    readonly iterations?: number | "infinite";
    readonly direction?: "normal" | "reverse" | "alternate";
    readonly fill?: "none" | "forwards" | "backwards" | "both";
    readonly timeline?: "scroll" | "view";
    readonly range?: "entry" | "exit" | "cover" | "contain";
  };
  readonly enter?: Timed & { readonly stagger?: string };
  readonly exit?: Timed;
};
