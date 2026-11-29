import { SHARED_MAX } from "./SHARED_MAX.ts";

/** Whether `el`'s box meets the viewport of its window. */
const shown = (el: Element, w: Window): boolean => {
  const r = el.getBoundingClientRect();
  return r.bottom > 0 && r.right > 0 && r.top < w.innerHeight && r.left < w.innerWidth && r.width > 0;
};

/**
 * The rules that name the shared elements of a page transition (k.head Page transitions): for each `data-k-share`
 * value an element of the leaving page holds in the viewport (at most `SHARED_MAX`), one rule giving every element
 * with that value one `view-transition-name` and the class `k-share`, so the arriving page's element with the value
 * takes the same name once it renders. Values match `[a-z][A-Za-z0-9.-]{0,63}`, so the selector needs no escape.
 */
export function sharedRules(doc: Document): string[] {
  const w = doc.defaultView;
  if (w === null) return [];
  const values: string[] = [];
  for (const el of doc.querySelectorAll("[data-k-share]")) {
    const v = el.getAttribute("data-k-share");
    if (v === null || values.includes(v) || !/^[a-z][A-Za-z0-9.-]{0,63}$/.test(v) || !shown(el, w)) continue;
    values.push(v);
    if (values.length === SHARED_MAX) break;
  }
  return values.map((v, i) => `[data-k-share="${v}"]{view-transition-name:k-share-${i};view-transition-class:k-share}`);
}
