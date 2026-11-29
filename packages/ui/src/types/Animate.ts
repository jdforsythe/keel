import type { TokenName } from "./TokenName.ts";

/** A time-driven animation: `iterations` 1 to 100 (default 1) or `'infinite'`. */
type Timed = {
  readonly name: TokenName;
  readonly duration: TokenName;
  readonly ease: TokenName;
  readonly delay?: TokenName;
  readonly iterations?: number | "infinite";
  readonly direction?: "normal" | "reverse" | "alternate";
  readonly fill?: "none" | "forwards" | "backwards" | "both";
  readonly timeline?: never;
  readonly range?: never;
};

/** A scroll-driven animation: the page's scroll progress, or the element's passage through the viewport. */
type Scrolled = {
  readonly name: TokenName;
  readonly ease: TokenName;
  readonly fill?: "none" | "forwards" | "backwards" | "both";
  readonly duration?: never;
  readonly delay?: never;
  readonly iterations?: never;
  readonly direction?: never;
} & (
  | { readonly timeline: "scroll"; readonly range?: never }
  | { readonly timeline: "view"; readonly range?: "entry" | "exit" | "cover" | "contain" }
);

/**
 * `animate={{ name, duration, ease, ... }}` (k.motion Animations): plays the `keyframes` token `name` when its class
 * arrives; with `timeline` it follows scrolling and takes no `duration`, `delay` or `iterations`.
 */
export type Animate = Timed | Scrolled;
