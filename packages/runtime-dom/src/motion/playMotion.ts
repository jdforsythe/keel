import { cx } from "../internal/cx.ts";
import { hasMotion } from "../internal/hasMotion.ts";
import { play } from "../internal/play.ts";
import { stillFor } from "../internal/stillFor.ts";

/**
 * For an element that runs its own enter and exit, a `dialog` `Part` (k.runtime Motion): called while it renders, it
 * answers `play(el, kind, done)`, which plays `kind` when `el` writes it and calls `done` when it ends, at once when
 * `el` writes none, in the harness and under a sim ctx. An exit sets `inert` and takes `data-k-entering` off first, and
 * takes `inert` off at the end; a dialog that opens again meanwhile stops it.
 */
export function playMotion(): (el: Element, kind: "enter" | "exit", done: () => void) => void {
  const still = stillFor(cx.owner?.root.ctx);
  return (el, kind, done) => {
    if (still || !hasMotion(el, kind)) {
      done();
      return;
    }
    if (kind === "enter") {
      play(el, "data-k-entering", () => {
        el.removeAttribute("data-k-entering");
        done();
      });
      return;
    }
    // As an exiting element (`exitNodes`): an enter still playing stops.
    el.setAttribute("inert", "");
    el.removeAttribute("data-k-entering");
    play(el, "data-k-exiting", () => {
      el.removeAttribute("data-k-exiting");
      el.removeAttribute("inert");
      done();
    });
  };
}
