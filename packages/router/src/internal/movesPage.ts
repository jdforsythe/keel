/**
 * Whether a navigation commit runs in a page transition (k.head Page transitions): the platform has
 * `startViewTransition`, the tokens hold `view.page` (the CSS's `--k-view-page` on `<html>`), motion is not reduced
 * (the platform's preference or `data-k-motion="reduce"`), and the navigation goes to another route unless `pageTransition`
 * says otherwise. Never in the harness, whose document has no `startViewTransition`.
 */
export function movesPage(doc: Document | null, otherRoute: boolean, pageTransition: boolean | undefined): boolean {
  if (pageTransition === false || !(otherRoute || pageTransition === true)) return false;
  if (doc === null || typeof doc.startViewTransition !== "function") return false;
  const w = doc.defaultView;
  const html = doc.documentElement;
  if (w === null || html.getAttribute("data-k-motion") === "reduce") return false;
  if (typeof w.matchMedia === "function" && w.matchMedia("(prefers-reduced-motion: reduce)").matches) return false;
  return w.getComputedStyle(html).getPropertyValue("--k-view-page").trim() !== "";
}
