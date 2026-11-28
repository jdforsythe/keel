import { simSlot } from "../internal/simSlot.ts";
import { makeSim } from "./makeSim.ts";

/** Evaluating this module installs the simulation (k.sim Entry); `true` once it has. */
export const simulation: boolean = (() => {
  simSlot.make = makeSim;
  return true;
})();
