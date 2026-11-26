import type { CtxEvent } from "../CtxEvent.ts";
import type { Observer } from "./Observer.ts";

/** Whether `o` receives `event` (k.ctx Observers). */
export function takes(o: Observer, event: CtxEvent): boolean {
  return o.kinds === "*" || o.kinds.has(event.kind);
}
