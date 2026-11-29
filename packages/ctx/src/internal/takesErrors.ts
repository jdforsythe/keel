import type { Observer } from "./Observer.ts";

/** Whether `o` takes errors: it names `'error'` itself; one given `'*'` receives them and takes none (k.ctx Reports). */
export function takesErrors(o: Observer): boolean {
  return o.kinds !== "*" && o.kinds.includes("error");
}
