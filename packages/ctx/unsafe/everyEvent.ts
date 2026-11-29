import type { CtxEvent } from "../src/CtxEvent.ts";
import type { ObservedEvent } from "../src/ObservedEvent.ts";
import { unsafe } from "./unsafe.ts";

/** An event given to an observer of `'*'`, as the events of its kinds `K`. */
export function everyEvent<K extends CtxEvent["kind"]>(event: CtxEvent): ObservedEvent<K> {
  return unsafe(
    "observe's kinds type EveryKind admits '*' only when K is never or every kind, and ObservedEvent of either is CtxEvent",
    () => event as ObservedEvent<K>,
  );
}
