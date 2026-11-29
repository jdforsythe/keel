import { sharedRules } from "./sharedRules.ts";

/** How long a transition waits for a shared image to decode before it starts (k.head Page transitions). */
const DECODE_MS = 100;

/**
 * After `update`, the arriving page's images among the shared elements `rules` name, decoded or `DECODE_MS` past,
 * whichever is first, so a shared image never morphs to an empty box; `undefined` with none to wait for.
 */
function decoded(doc: Document, rules: readonly string[]): Promise<void> | undefined {
  const w = doc.defaultView;
  if (w === null || rules.length === 0) return undefined;
  const images = rules
    .flatMap((r) => Array.from(doc.querySelectorAll(r.slice(0, r.indexOf("{")))))
    .flatMap((el) => (el instanceof w.HTMLImageElement ? [el.decode().catch(() => undefined)] : []));
  if (images.length === 0) return undefined;
  return Promise.race([
    Promise.all(images).then(() => undefined),
    new Promise<void>((resolve) => w.setTimeout(resolve, DECODE_MS)),
  ]);
}

/**
 * Run `update`, a navigation's commit with its scroll and focus moves, inside `document.startViewTransition` (k.head
 * Page transitions), typed `back` for a move to an earlier entry where the platform takes types. The shared elements are named through a constructed
 * stylesheet that lives as long as the transition, so no element gets a `style` attribute; the arriving page's shared
 * images are decoded, for at most 100 ms, before the new state is captured and the transition starts.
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
  // The new state is captured once the update's promise settles: a shared image's decode, at most 100 ms.
  const run = (): Promise<void> | undefined => {
    update();
    return decoded(doc, rules);
  };
  const t = doc.startViewTransition(typed ? { update: run, types: back ? ["back"] : [] } : run);
  const end = (): void => {
    if (sheet !== null) doc.adoptedStyleSheets = doc.adoptedStyleSheets.filter((s) => s !== sheet);
  };
  // `finished` rejects only when `update` throws; the commit has reported that already.
  void t.finished.then(end, end);
}
