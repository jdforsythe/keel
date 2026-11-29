import { PLACED_CODES } from "./PLACED_CODES.ts";
import type { ProblemRecord } from "./ProblemRecord.ts";

/**
 * Whether `placeRefusals` reads the bundle's source map for `problems`: a refusal (E1050 with `what`), an E1209 or an
 * E1577 that has frames to place.
 */
export const mapsFrames = (problems: readonly ProblemRecord[]): boolean =>
  problems.some(
    (p) => (p.frames?.length ?? 0) > 0 && ((p.code === "E1050" && p.what !== undefined) || PLACED_CODES.has(p.code)),
  );
