/**
 * Take every `id`, `data-k` and `name` off `el` and its subtree, so the content that replaces it alone holds them and no
 * field of it is submitted with a form (k.runtime Motion).
 */
export function stripIds(el: Element): void {
  for (const n of [el, ...el.querySelectorAll("[id],[data-k],[name]")]) {
    n.removeAttribute("id");
    n.removeAttribute("data-k");
    n.removeAttribute("name");
  }
}
