import { report as ctxReport } from "@keel/ctx/internal";
import type { Owner } from "./Owner.ts";

/**
 * Route an unexpected throw to the nearest Boundary; rethrow when there is none. Once `owner` is gone (a handler's
 * promise rejecting after its Boundary is disposed) it is one ctx `error` event, as the router reports a rejection,
 * with no fallback (k.fallbacks Boundaries, k.ctx Reports).
 */
export function report(owner: Owner, error: unknown, at: string): void {
  if (owner.gone) {
    ctxReport(owner.root.ctx, {
      kind: "error",
      error: { code: "keel.unexpected", message: String(error), data: { at } },
    });
    return;
  }
  const c = owner.catcher;
  if (c === null) throw error;
  c.fail(error, at);
}
