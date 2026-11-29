/**
 * Whether the app writes a motion prop (`transition`, `animate`, `enter`, `exit`) on a base element or `Part`, or its
 * tokens hold one in a look or a `base` set. True here, so a run from source (tests, `keel dev`) has every prop; a
 * `vite build` with the Keel plugin serves this module as `false` when neither does (k.compiler Build), and the bundler
 * then drops the run-time code it guards, so an app that never writes one carries no bytes for it.
 */
export const USES_MOTION: boolean = true;
