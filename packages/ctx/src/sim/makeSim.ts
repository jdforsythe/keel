import { Schedule } from "../Schedule.schema.ts";
import type { SimCtx } from "../SimCtx.ts";
import { E1604 } from "../internal/E1604.ts";
import { simClock } from "../internal/simClock.ts";
import { simNet } from "../internal/simNet.ts";
import { simRandom } from "../internal/simRandom.ts";
import type { MakeSim } from "../internal/simSlot.ts";
import { simStorage } from "../internal/simStorage.ts";

/** A sim ctx's capabilities (k.sim): the schedule parsed (else E1604), its offline windows timed on the clock. */
export const makeSim: MakeSim = (seed, schedule, changed) => {
  const parsed = Schedule.parse(schedule ?? { net: [], storage: [], offline: [], plans: {} });
  if (!parsed.ok) throw E1604(`schedule: ${parsed.error.message}`);
  const { net: steps, storage, offline, plans } = parsed.value;
  const timers = offline.flatMap(({ at, ms }) => [
    { at, fn: () => net.setOnline(false) },
    { at: at + ms, fn: () => net.setOnline(true) },
  ]);
  const clock = simClock(timers);
  const net = simNet(changed, clock, steps);
  const ctx: SimCtx = { clock, random: simRandom(seed), net, storage: simStorage(storage) };
  return { ctx, plans };
};
