import type { CtxEvent } from "../CtxEvent.ts";

/** One observer of a ctx: the kinds it receives (`"*"` every kind) and its function, which filters by them (k.ctx Observers). */
export interface Observer {
  readonly kinds: "*" | readonly CtxEvent["kind"][];
  readonly fn: (event: CtxEvent) => void;
}
