/**
 * A person's pick of scheme, theme and motion (k.schemes Choice, k.motion Choice), read and set through `appearance(ctx)`: `scheme()` and
 * `theme()` are reactive reads, `set` writes as a pick in `SchemeSelect` or `ThemeSelect` does and returns `true`, or
 * `false` with no change for a theme it does not know or with no document.
 */
export type Appearance = {
  readonly scheme: () => "system" | "light" | "dark";
  readonly theme: () => string;
  /** The visitor's motion choice (k.motion Choice): `reduce`, or `system` to follow the platform. */
  readonly motion: () => "system" | "reduce";
  /** True when `motion()` is `reduce` or the platform prefers reduced motion; false under a sim ctx until `set`. */
  readonly reduced: () => boolean;
  readonly set: (pick: {
    readonly scheme?: "system" | "light" | "dark";
    readonly theme?: string;
    readonly motion?: "system" | "reduce";
  }) => boolean;
};
