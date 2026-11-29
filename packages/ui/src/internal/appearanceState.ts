import { type Capability, type Ctx, register } from "@keel/ctx";
import { type Signal, scope, signal } from "@keel/reactive";

/**
 * The per-ctx state behind `appearance(ctx)`: whether the ctx is a sim one, a version each pick bumps, the motion pick
 * where no document holds it, and whether the platform prefers reduced motion (k.motion Choice), followed as it changes.
 */
type State = {
  readonly sim: boolean;
  readonly version: Signal<number>;
  readonly motion: Signal<"system" | "reduce">;
  readonly platform: Signal<boolean>;
};

/** A signal that lives as long as its ctx, in a detached scope of its own: a capability is built on first access, wherever that is. */
function owned<T>(initial: T): Signal<T> {
  const made: Signal<T>[] = [];
  scope(
    () => {
      made.push(signal(initial));
    },
    { detached: true },
  );
  const s = made[0];
  if (s === undefined) throw new Error("appearance: scope ran no setup");
  return s;
}

/** `prefers-reduced-motion: reduce` on the platform, followed as it changes; false where there is no `matchMedia`. */
function platformReduced(): Signal<boolean> {
  const match = globalThis.matchMedia;
  if (typeof match !== "function") return owned(false);
  const query = match.call(globalThis, "(prefers-reduced-motion: reduce)");
  const s = owned(query.matches);
  query.addEventListener("change", (e) => s.set(e.matches));
  return s;
}

const make = (sim: boolean): State => ({
  sim,
  version: owned(0),
  motion: owned<"system" | "reduce">("system"),
  platform: sim ? owned(false) : platformReduced(),
});

const IMPLS: Capability<State> = {
  real: () => make(false),
  shell: () => make(false),
  sim: () => make(true),
};
let accessor: ((ctx: Ctx) => State) | undefined;

/**
 * The `appearance` capability's state for `ctx`, registered on first use so that an app that never reads a pick
 * carries no capability for it.
 */
export function appearanceState(ctx: Ctx): State {
  accessor ??= register("appearance", IMPLS);
  return accessor(ctx);
}
