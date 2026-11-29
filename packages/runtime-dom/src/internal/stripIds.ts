/** Take every `id` and `data-k` off `el` and its subtree, so the content that replaces it alone holds them (k.runtime Motion). */
export function stripIds(el: Element): void {
  for (const n of [el, ...el.querySelectorAll("[id],[data-k]")]) {
    n.removeAttribute("id");
    n.removeAttribute("data-k");
  }
}
