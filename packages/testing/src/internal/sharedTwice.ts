import { fail } from "./fail.ts";

/**
 * E1831 (k.head Page transitions): a `share` value on two elements of one render, which a page transition cannot
 * morph into one; thrown for the first such value in document order, naming the two elements' ids.
 */
export function sharedTwice(root: Element): void {
  const seen = new Map<string, Element>();
  for (const el of Array.from(root.querySelectorAll("[data-k-share]"))) {
    const v = el.getAttribute("data-k-share") ?? "";
    const first = seen.get(v);
    if (first === undefined) {
      seen.set(v, el);
      continue;
    }
    throw fail("E1831", `share "${v}" on two elements: ${first.id}, ${el.id}; give each its own value`, {
      share: v,
      ids: [first.id, el.id],
    });
  }
}
