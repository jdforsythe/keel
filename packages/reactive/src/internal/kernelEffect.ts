import type { Effect } from "../types/Effect.ts";
import type { Resource } from "../types/Resource.ts";
import type { Signal } from "../types/Signal.ts";
import { dispose } from "./dispose.ts";
import { watch } from "./watch.ts";

/**
 * `effect` for a kernel package's own bindings (a text, a branch, a list, a part's state): the same node, but not
 * page work, so a level whose only effects are the kernel's own renders static (k.runtime Page work). The compiler's
 * `data-k` marks what such a binding needs.
 */
export function kernelEffect(
  fn: () => void,
  options?: { writes?: readonly (Signal<unknown> | Resource<unknown>)[] },
): Effect {
  const n = watch("effect", fn, options?.writes ?? []);
  return { dispose: () => dispose(n) };
}
