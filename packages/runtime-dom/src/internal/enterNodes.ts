import type { Root } from "./Root.ts";
import { STAGGER_MAX } from "./STAGGER_MAX.ts";
import { hasMotion } from "./hasMotion.ts";
import { play } from "./play.ts";
import { stillFor } from "./stillFor.ts";

/**
 * Enter (k.runtime Motion): each top-level element of `nodes` writing `enter` takes `data-k-entering` until its
 * animation ends, and `data-k-stagger="<n>"` when `n` is above 0 (at most `STAGGER_MAX`); the CSS delays only an
 * `enter` that names a `stagger`. Nothing in the harness or under a sim ctx.
 */
export function enterNodes(nodes: readonly Node[], n: number, root: Root): void {
  if (stillFor(root.ctx)) return;
  for (const node of nodes) {
    if (!(node instanceof Element) || !hasMotion(node, "enter")) continue;
    if (n > 0) node.setAttribute("data-k-stagger", String(Math.min(n, STAGGER_MAX)));
    play(node, "data-k-entering", () => {
      node.removeAttribute("data-k-entering");
      node.removeAttribute("data-k-stagger");
    });
  }
}
