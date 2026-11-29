import type ts from "typescript";

/**
 * What a type keeps (k.stored Keeps), as bits: 1 a promise, 2 a `Result` (a promise of one is both), 4 the type is
 * direct. `direct` answers without reading an object type's properties; `kept` reads them too.
 */
export type CarrierTypes = {
  /** The bits of a direct type, 0 for any other. */
  readonly direct: (t: ts.Type) => number;
  /** The bits of a type that keeps a carrier: a direct type, or an object type with a property that keeps one. */
  readonly kept: (t: ts.Type) => number;
  /** Whether `t` is a promise, a `Result`, or a union with one: a carrier itself, no collection of them. */
  readonly carrier: (t: ts.Type) => boolean;
  /** The bits 2 and 4 of an object type, a default library's aside, with a property whose type is direct and keeps a `Result`; 0 for any other. */
  readonly holder: (t: ts.Type) => number;
};
