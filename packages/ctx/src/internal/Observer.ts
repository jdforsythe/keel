import type { CtxEvent } from "../CtxEvent.ts";

/** One observer of a ctx: the kinds it receives (`"*"` every kind) and its function (k.ctx Observers). */
export interface Observer {
  readonly kinds: ReadonlySet<CtxEvent["kind"]> | "*";
  readonly fn: (event: CtxEvent) => void;
}
