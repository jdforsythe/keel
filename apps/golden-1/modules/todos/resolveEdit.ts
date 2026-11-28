import type { Ctx } from "@keel/ctx";
import { defect } from "@keel/schema";
import { type Resolution, resolve } from "@keel/std-offline";
import { tx } from "@keel/store";
import { boardOutbox } from "./boardOutbox.ts";
import { editorChart } from "./editorChart.ts";
import { editorFollow } from "./editorFollow.ts";
import { editorStuck } from "./editorStuck.ts";

/**
 * Keep mine or Keep theirs on a refused edit (`key` in `boardOutbox`), through `editorChart`: an edit still `saving`
 * learns of the refusal first (`refused`), then `mine` sends it again within the chart's 3 tries and `theirs` drops
 * it. Keep mine does nothing once the edit has used its tries (`editorStuck`). Keep mine returns once the outbox has
 * answered the re-send (or holds it queued), and the chart follows that answer (`editorFollow`). Resolves true when
 * the outbox applied the choice.
 */
export async function resolveEdit(ctx: Ctx, key: string, resolution: Resolution): Promise<boolean> {
  // The chart's events take `{}`, hold no invariant and run under the panel's `uses`: a refused one is a bug.
  const refused = tx(editorChart.events.refused, {});
  if (!refused.ok) defect("the editor chart refused its refused event", { cause: refused.error });
  if (resolution === "mine" && editorStuck()) return false;
  const chosen = tx(resolution === "mine" ? editorChart.events.mine : editorChart.events.theirs, {});
  if (!chosen.ok) defect("the editor chart refused a resolution event", { cause: chosen.error });
  const applied = await resolve(ctx, boardOutbox, key, resolution);
  if (applied === false) return false;
  const followed = editorFollow();
  if (!followed.ok) defect("the editor chart refused the outbox's outcome", { cause: followed.error });
  return true;
}
