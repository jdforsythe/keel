/**
 * Whether the app's tokens hold a `view` token (`view.page` or `view.share`, k.head Page transitions). True here, so a
 * run from source (tests, `keel dev`) has every prop; a `vite build` with the Keel plugin serves this module as `false`
 * when they hold none (k.compiler Build), and the bundler then drops the run-time code it guards (the page transition,
 * `pageTransition`), so an app with no page transition carries no bytes for it.
 */
export const USES_VIEW: boolean = true;
