import type { Edit } from "../types/Edit.ts";

/** One E1456 site (`floatingPromises`): its offset, its message, and for the first of a statement in an `async` body the edits of its fix. */
export type Floating = {
  readonly at: number;
  readonly message: string;
  readonly fix: readonly Edit[] | null;
};
