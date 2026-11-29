import type { OutRecord } from "../types/OutRecord.ts";
import type { Write } from "../types/Write.ts";

/**
 * What an operation produced: records to render and file effects for the host (empty for pure queries); `stderr`
 * text and an exit `code` floor from a host step the operation ran (`Io.build`); `ids`, a build's derived `ids.json` as
 * its file holds it, written or not (a frozen build writes none), for a reader in the same run (k.derived Readers).
 */
export type Outcome = {
  readonly records: readonly OutRecord[];
  readonly writes: readonly Write[];
  readonly stderr?: string;
  readonly code?: number;
  readonly ids?: string;
};
