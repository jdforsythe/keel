import type { Chan } from "./Chan.ts";

/** Tell the runners of `c` the queue changed. */
export function wake(c: Pick<Chan, "v" | "wake">): void {
  c.v++;
  for (const w of c.wake) w();
}
