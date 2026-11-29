import { sharedRules } from "./sharedRules.ts";

/**
 * Run `update`, a navigation's commit with its scroll and focus moves, inside `document.startViewTransition` (k.head
 * Page transitions), typed `back` for a move to an earlier entry. The shared elements are named through a constructed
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
  const t = doc.startViewTransition({ update, types: back ? ["back"] : [] });
  const end = (): void => {
    if (sheet !== null) doc.adoptedStyleSheets = doc.adoptedStyleSheets.filter((s) => s !== sheet);
  };
  // `finished` rejects only when `update` throws; the commit has reported that already.
  void t.finished.then(end, end);
}
