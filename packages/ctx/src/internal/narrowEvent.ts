import type { CtxEvent } from "../CtxEvent.ts";
import type { ObservedEvent } from "../ObservedEvent.ts";

type Narrowings = { readonly [P in CtxEvent["kind"]]: (event: CtxEvent) => ObservedEvent<P> | undefined };

/** Each kind's narrowing: the event itself when it is of that kind, else `undefined`; each arm is the type checker's own proof. */
const BY_KIND: Narrowings = {
  nav: (e) => (e.kind === "nav" ? e : undefined),
  fire: (e) => (e.kind === "fire" ? e : undefined),
  resource: (e) => (e.kind === "resource" ? e : undefined),
  error: (e) => (e.kind === "error" ? e : undefined),
  save: (e) => (e.kind === "save" ? e : undefined),
  net: (e) => (e.kind === "net" ? e : undefined),
};

/** `event` when it is of one of `kinds`, narrowed to that kind's event, else `undefined` (k.ctx Observers). */
export function narrowEvent<K extends CtxEvent["kind"]>(
  kinds: readonly K[],
  event: CtxEvent,
): ObservedEvent<K> | undefined {
  for (const k of kinds) {
    const of = BY_KIND[k](event);
    if (of !== undefined) return of;
  }
  return undefined;
}
