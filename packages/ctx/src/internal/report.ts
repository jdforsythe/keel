import type { Ctx } from "../Ctx.ts";
import type { CtxEvent } from "../CtxEvent.ts";
import { KEPT_ERRORS } from "./KEPT_ERRORS.ts";
import { clientCtxs } from "./clientCtxs.ts";
import { hubOf } from "./hubOf.ts";
import { hubs } from "./hubs.ts";
import { platformReport } from "./platformReport.ts";
import { quietDepth } from "./quietDepth.ts";
import { takesErrors } from "./takesErrors.ts";

/**
 * Deliver `event` to every observer of `ctx`, synchronously, in registration order; a throw in one stops no other
 * and goes to the platform's report as `String` of the thrown value (k.ctx Observers). A `nav` is kept as the ctx's current route even when nothing observes, and the first
 * `KEPT_ERRORS` `error` events after it are kept with it, each stamped `at` (`clock.now()`), so an observer added later gets them with their report time. A `fire` inside
 * `quiet` (kernel code moving the focus) is dropped. A `keel.unexpected` `error` that no observer naming `'error'` takes (receives without throwing) also
 * goes to the platform's report (`platformReport`, k.ctx Reports): `reportError` on a client ctx, `console.error` on any other; `platform` false for an
 * event the platform has already reported (a page's unhandled rejection). Kernel producers only.
 */
export function report(ctx: Ctx | undefined, event: CtxEvent, platform = true): void {
  if (ctx === undefined) return;
  // Kept for a new observer, stamped with the report time it replays them with.
  if (event.kind === "nav") {
    const hub = hubOf(ctx);
    hub.nav = { ...event, at: ctx.clock.now() };
    hub.errors = [];
  }
  if (event.kind === "error") {
    const kept = hubOf(ctx).errors;
    if (kept.length < KEPT_ERRORS) kept.push({ ...event, at: ctx.clock.now() });
  }
  if (event.kind === "fire" && quietDepth.n > 0) return;
  const fns = hubs.get(ctx)?.fns ?? [];
  const client = clientCtxs.has(ctx);
  // An error is taken when an observer naming `'error'` received it and did not throw (k.ctx Reports).
  let taken = false;
  for (const o of [...fns])
    try {
      o.fn(event);
      if (takesErrors(o)) taken = true;
    } catch (thrown) {
      // An observer's throw stops no other observer and is reported to the platform, never as an event.
      platformReport(String(thrown), client);
    }
  // No observer taking errors took it: the platform's report does, so no error ends unseen (k.ctx Reports).
  if (platform && event.kind === "error" && event.error.code === "keel.unexpected" && !taken)
    platformReport(event.error.message, client);
}
