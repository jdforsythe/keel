import type { Schedule } from "../Schedule.schema.ts";
import type { SimCtx } from "../SimCtx.ts";

/** What `@keel/ctx/sim` installs: a sim ctx's capabilities and plans for a seed, a schedule and the net's report. */
export type MakeSim = (
  seed: number,
  schedule: unknown,
  changed: (online: boolean) => void,
) => { readonly ctx: SimCtx; readonly plans: Schedule["plans"] };
