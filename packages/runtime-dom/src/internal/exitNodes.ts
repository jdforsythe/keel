import type { Root } from "./Root.ts";
import { hasMotion } from "./hasMotion.ts";
import { motionHook } from "./motionHook.ts";
import { play } from "./play.ts";
import { stillFor } from "./stillFor.ts";
import { stripIds } from "./stripIds.ts";

const NONE: ReadonlySet<Node> = new Set();

/**
 * Exit (k.runtime Motion): each top-level element of `nodes` writing `exit`, its scope already disposed, becomes an
 * exiting element: `inert`, `data-k-exiting`, no `id`, `data-k` or `name` in its subtree, left in place until its exit
 * animation ends (bounded by its timing), then removed; one still entering stops. One with no animation started is removed with the rest. Answers the nodes kept. None
 * in the harness, under a sim ctx or while a navigation commits.
 */
export function exitNodes(nodes: readonly Node[], root: Root): ReadonlySet<Node> {
  if (motionHook.leaving > 0 || stillFor(root.ctx)) return NONE;
  const kept = new Set<Node>();
  for (const node of nodes) {
    if (!(node instanceof Element) || !node.isConnected || !hasMotion(node, "exit")) continue;
    node.setAttribute("inert", "");
    node.removeAttribute("data-k-entering");
    stripIds(node);
    let ended = false;
    play(node, "data-k-exiting", () => {
      ended = true;
      node.parentNode?.removeChild(node);
    });
    if (!ended) kept.add(node);
  }
  return kept;
}
