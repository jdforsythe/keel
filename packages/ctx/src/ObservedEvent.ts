import type { CtxEvent } from "./CtxEvent.ts";

/** The events an observer of kinds `K` receives; with no kind named (`'*'`), every event (k.ctx Observers). */
export type ObservedEvent<K extends CtxEvent["kind"]> = [K] extends [never]
  ? CtxEvent
  : Extract<CtxEvent, { readonly kind: K }>;
