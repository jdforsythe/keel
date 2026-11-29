/**
 * `navigate`'s options (k.router Client): `replace` replaces the current entry instead of pushing; `pageTransition`
 * (k.head Page transitions) runs a page transition for a navigation that keeps the page with `true`, and cuts with
 * `false`.
 */
export type NavigateOptions = { readonly replace?: boolean; readonly pageTransition?: boolean };
