import type { Edit } from "../types/Edit.ts";

/** One E1456 or E1453 site of the type pass (`floatingPromises`, `storedCarriers`): its offset, its message, and its fix where one exists. */
export type Floating = {
  /** E1456, or E1453 for a `Result`. */
  readonly code: "E1456" | "E1453";
  readonly at: number;
  readonly message: string;
  readonly fix: readonly Edit[] | null;
  /** The section that states the rule, where it is not the code's first (k.floating, k.failures). */
  readonly see?: string;
  /** A made value in a position that reads nothing: dropped where a statement rule reports the same offset. */
  readonly soft?: boolean;
};
