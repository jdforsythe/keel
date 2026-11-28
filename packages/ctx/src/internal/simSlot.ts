import type { MakeSim } from "./MakeSim.ts";
import { realmShared } from "./realmShared.ts";

/** The realm's slot (`Symbol.for("keel.ctx.sim")`), keyed by the global object, so every copy of `@keel/ctx` reads one. */
const slot = realmShared<object, MakeSim>("keel.ctx.sim");

/**
 * The simulation `createCtx` makes a sim ctx with (k.sim Entry): set by evaluating `@keel/ctx/sim`, unset until then,
 * so `@keel/ctx` itself carries none of the simulated clock, net, random and storage. One per realm.
 */
export const simSlot = {
  get make(): MakeSim | undefined {
    return slot.get(globalThis);
  },
  set make(make: MakeSim | undefined) {
    if (make === undefined) slot.delete(globalThis);
    else slot.set(globalThis, make);
  },
};
