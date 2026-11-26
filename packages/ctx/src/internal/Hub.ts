import type { CtxEvent } from "../CtxEvent.ts";
import type { Observer } from "./Observer.ts";

/**
 * One ctx's observers in registration order, the last `nav` reported, and the `error` events reported since it (the
 * first `KEPT_ERRORS`); a new observer gets that `nav`, then those errors, each when its kinds take it.
 */
export interface Hub {
  readonly fns: Observer[];
  nav: (CtxEvent & { readonly kind: "nav" }) | undefined;
  errors: (CtxEvent & { readonly kind: "error" })[];
}
