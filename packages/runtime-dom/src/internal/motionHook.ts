import type { Root } from "./Root.ts";

/**
 * The motion entry's hooks into the structural ops (k.runtime Motion), null until `motionOn()` runs: `enter` hears the
 * top-level nodes an op inserted after its first run, `n` the row's place among those one commit inserted into one
 * `For`; `exit` hears the nodes an op removes, once their scope is disposed, and answers the ones it keeps in place.
 * `leaving` counts the navigations whose commit is running: an `exit` in the page they leave does not play.
 */
export const motionHook: {
  enter: ((nodes: readonly Node[], n: number, root: Root) => void) | null;
  exit: ((nodes: readonly Node[], root: Root) => ReadonlySet<Node>) | null;
  leaving: number;
} = { enter: null, exit: null, leaving: 0 };
