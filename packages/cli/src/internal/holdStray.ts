import type { Diag } from "./Diag.ts";
import { heldStrays } from "./heldStrays.ts";

const located = (d: Diag): boolean => d.path !== undefined;
const sameSite = (a: Diag, b: Diag): boolean => a.path === b.path && a.line === b.line && a.col === b.col;

/**
 * Hold one stray rejection's E1577 record (k.process Stray rejections). A command evaluates the same app code more than
 * once (the routes, the surface, each Vite build), so the same rejection arrives once per evaluation, located where
 * the evaluation keeps the app's paths and unlocated where it runs a bundle. It is one rejection: a record with the
 * same message as one held is dropped, unless it is located and the held one is not, which it then replaces, or it is
 * located at another site.
 */
export function holdStray(record: Diag): void {
  const same = heldStrays.filter((d) => d.message === record.message);
  if (!located(record)) {
    if (same.length === 0) heldStrays.push(record);
    return;
  }
  if (same.some((d) => sameSite(d, record))) return;
  const bare = heldStrays.findIndex((d) => d.message === record.message && !located(d));
  if (bare === -1) heldStrays.push(record);
  else heldStrays[bare] = record;
}
