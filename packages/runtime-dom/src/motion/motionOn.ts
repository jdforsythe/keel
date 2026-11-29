import { enterNodes } from "../internal/enterNodes.ts";
import { exitNodes } from "../internal/exitNodes.ts";
import { motionHook } from "../internal/motionHook.ts";

/**
 * Turn on enter and exit for the structural ops (k.runtime Motion). `@keel/ui` calls it when an element first writes
 * an `enter` or `exit` class, so an app that writes neither carries none of this. Idempotent.
 */
export function motionOn(): void {
  motionHook.enter = enterNodes;
  motionHook.exit = exitNodes;
}
