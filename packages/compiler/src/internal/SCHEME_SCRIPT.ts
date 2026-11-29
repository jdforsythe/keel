/**
 * The first-paint script of a `client` or `static` document (k.schemes First paint, k.motion Choice): a classic script,
 * at most 300 bytes, that sets `data-k-scheme` on `<html>` from the `keel-scheme` cookie when it is `light` or `dark`,
 * `data-k-theme` from the `keel-theme` cookie when it has a theme name's form, and `data-k-motion="reduce"` from
 * `keel-motion=reduce`.
 */
export const SCHEME_SCRIPT =
  '(function(){var c="; "+document.cookie+";",h=document.documentElement;[["data-k-scheme",/; keel-scheme=(light|dark);/],["data-k-theme",/; keel-theme=([a-z][A-Za-z0-9]{0,23});/],["data-k-motion",/; keel-motion=(reduce);/]].forEach(function(p){var m=p[1].exec(c);if(m)h.setAttribute(p[0],m[1])})})();\n';
