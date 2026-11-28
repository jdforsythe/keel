import type { Schedule } from "../Schedule.schema.ts";
import type { SimCtx } from "../SimCtx.ts";
import { realmShared } from "./realmShared.ts";

/** What `@keel/ctx/sim` installs: a sim ctx's capabilities and plans for a seed, a schedule and the net's report. */
export type MakeSim = (
  seed: number,
  schedule: unknown,
  changed: (online: boolean) => void,
) => { readonly ctx: SimCtx; readonly plans: Schedule["plans"] };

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
