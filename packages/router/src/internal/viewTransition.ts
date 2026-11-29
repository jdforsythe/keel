import { sharedRules } from "./sharedRules.ts";

/**
 * Run `update`, a navigation's commit with its scroll and focus moves, inside `document.startViewTransition` (k.head
 * Page transitions), typed `back` for a move to an earlier entry where the platform takes types. The shared elements are named through a constructed
 * stylesheet that lives as long as the transition, so no element gets a `style` attribute.
 */
export function viewTransition(doc: Document, update: () => void, back: boolean): void {
  if (typeof doc.startViewTransition !== "function") {
    update();
    return;
  }
  const rules = sharedRules(doc);
  const sheet = rules.length === 0 ? null : new (doc.defaultView ?? globalThis).CSSStyleSheet();
  if (sheet !== null) {
    sheet.replaceSync(rules.join("\n"));
    doc.adoptedStyleSheets = [...doc.adoptedStyleSheets, sheet];
  }
  // A platform that takes no transition types plays `page`'s own keyframes going back too.
  const vt: unknown = doc.defaultView === null ? undefined : Reflect.get(doc.defaultView, "ViewTransition");
  const proto: unknown = typeof vt === "function" ? Reflect.get(vt, "prototype") : undefined;
  const typed = typeof proto === "object" && proto !== null && Reflect.has(proto, "types");
  const t = doc.startViewTransition(typed ? { update, types: back ? ["back"] : [] } : update);
  const end = (): void => {
    if (sheet !== null) doc.adoptedStyleSheets = doc.adoptedStyleSheets.filter((s) => s !== sheet);
  };
  // `finished` rejects only when `update` throws; the commit has reported that already.
  void t.finished.then(end, end);
}
