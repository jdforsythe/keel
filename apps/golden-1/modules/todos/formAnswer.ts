import type { Ctx } from "@keel/ctx";
import { type KeelError, type Result, err, ok } from "@keel/schema";
import { type OutboxResult, resolve } from "@keel/std-offline";
import { WriteRefusal } from "../api/WriteRefusal.schema.ts";
import { boardOutbox } from "./boardOutbox.ts";

/**
 * What a Form action answers after sending through `boardOutbox`: `ok(null)` once the write is sent, queued or held as
 * a conflict (the outbox panel shows the last two). A failed write leaves the outbox, since the Form shows it: a 422's
 * `keel.fields` goes to its fields, any other error to the Form.
 */
export async function formAnswer<O>(
  ctx: Ctx,
  endpoint: string,
  r: OutboxResult<O>,
): Promise<Result<null, KeelError<string, unknown>>> {
  if (r.state !== "failed") return ok(null);
  const entry = boardOutbox
    .get("entries")
    .filter((e) => e.state === "failed" && e.endpoint === endpoint)
    .at(-1);
  if (entry !== undefined) await resolve(ctx, boardOutbox, entry.key, "theirs");
  const e = r.error;
  if (e.code !== "api.status") return err(e);
  const refusal = WriteRefusal.parse(e.data.body);
  if (!refusal.ok)
    switch (refusal.error.code) {
      // A body that is no refusal of a write: the status error itself is the answer.
      case "schema.invalid":
        return err(e);
    }
  return err(refusal.value);
}
