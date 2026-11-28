import type { CtxEvent } from "./CtxEvent.ts";

/** The kinds an observer receives: a non-empty array of `CtxEvent` kinds, or `"*"` for every kind (k.ctx Observers). */
export type ObserveKinds = "*" | readonly [CtxEvent["kind"], ...CtxEvent["kind"][]];
