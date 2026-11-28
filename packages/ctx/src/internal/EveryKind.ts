import type { CtxEvent } from "../CtxEvent.ts";

/** `'*'` where an observer's kinds `K` are none named or every kind, else nothing: `'*'` receives every event, so it fits only an observer typed for every event (k.ctx Observers). */
export type EveryKind<K extends CtxEvent["kind"]> = [K] extends [never]
  ? "*"
  : [CtxEvent["kind"]] extends [K]
    ? "*"
    : never;
