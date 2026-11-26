import type { Ctx } from "@keel/ctx";
import { report } from "@keel/ctx/internal";
import { unexpected } from "./unexpected.ts";

/**
 * Hands work the router starts from a browser event it does not await (a history pop, a link click, the first load,
 * a mount request) to the ctx's error report (k.ctx `error`), as a Boundary reports a handler's rejection: a
 * rejection is one `error` event with `keel.unexpected`, its message the thrown `Error`'s.
 */
export function reportRejection(ctx: Ctx, work: Promise<unknown>): void {
  work.then(undefined, (thrown: unknown) =>
    report(ctx, {
      kind: "error",
      error: unexpected(thrown instanceof Error && thrown.message !== "" ? thrown.message : "keel.unexpected"),
    }),
  );
}
