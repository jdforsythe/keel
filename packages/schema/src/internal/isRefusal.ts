import { refusals } from "./refusals.ts";

/** Whether `x` is a coded refusal a kernel package made in this realm (k.process Refusals at start, k.identity). */
export function isRefusal(x: unknown): x is Error & { readonly code: string } {
  return x instanceof Error && refusals.has(x);
}
