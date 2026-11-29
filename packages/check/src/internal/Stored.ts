import type ts from "typescript";
import type { Floating } from "./Floating.ts";

/** What `storedCarriers` finds in one file: its diagnostics, and the expressions that are uses of a place. */
export type Stored = {
  readonly found: readonly Floating[];
  /** Each use of a place, with the expressions it reaches: a statement rule reports none of them (k.given Lost). */
  readonly uses: ReadonlySet<ts.Node>;
};
