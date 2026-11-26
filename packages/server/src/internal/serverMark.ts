import { serverProcess } from "@keel/reactive/internal";

/**
 * Marks this process a server (k.reactive Tasks) before the generated entry evaluates any app module: the production
 * entry and `keel dev`'s server module call it first, ahead of their dynamic imports of `topology.ts`, the routes and
 * the runners, so a `task` started while those modules evaluate throws E1209.
 */
export function markServer(): void {
  serverProcess.on = true;
}
