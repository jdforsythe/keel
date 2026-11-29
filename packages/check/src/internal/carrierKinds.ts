import ts from "typescript";
import { typeArgumentsOf } from "../../unsafe/typeArgumentsOf.ts";
import type { CarrierTypes } from "./CarrierTypes.ts";
import { isResultType } from "./isResultType.ts";
import { isThenableType } from "./isThenableType.ts";
import { leastBits } from "./leastBits.ts";

const PROMISE = 1;
const RESULT = 2;
const DIRECT = 4;
const OPAQUE = ts.TypeFlags.Any | ts.TypeFlags.Unknown | ts.TypeFlags.TypeParameter | ts.TypeFlags.Never;
const STRUCTURED = ts.TypeFlags.Object | ts.TypeFlags.Union | ts.TypeFlags.Intersection;
/** The default library's collections of k.stored Keeps; an iterator or generator of any name is one too. */
const COLLECTIONS = new Set([
  "Array",
  "ReadonlyArray",
  "Set",
  "ReadonlySet",
  "Map",
  "ReadonlyMap",
  "WeakMap",
  "WeakSet",
]);
const ITERATES = /Iterable|Iterator|Generator/;
const LIB = /[\\/]typescript[\\/]lib[\\/]/;
const REACTIVE = /[\\/]reactive[\\/]/;

const declaredIn = (t: ts.Type, where: RegExp): boolean =>
  t.getSymbol()?.declarations?.some((d) => where.test(d.getSourceFile().fileName)) === true;

/** Whether `t` is a generic instance whose type arguments are what it holds: a default library collection, a `Signal` or a `Computed`. */
function container(t: ts.Type): boolean {
  const name = t.getSymbol()?.getName();
  if (name === undefined) return false;
  if (name === "Signal" || name === "Computed") return declaredIn(t, REACTIVE);
  return (COLLECTIONS.has(name) || ITERATES.test(name)) && declaredIn(t, LIB);
}

/**
 * The reader of what a type keeps (k.stored Keeps): `direct` and `kept` are least values over the types a type is made
 * of, a cycle among them read until it settles, five levels of one declaration deep at most (`leastBits`).
 */
export function carrierKinds(checker: ts.TypeChecker): CarrierTypes {
  /** The failed half of a `Result`, alone or in a union (`Err<E> | undefined`, a `Result` narrowed by `!r.ok`): `ok` typed `false` beside `error`. */
  const failed = (t: ts.Type): boolean => {
    if (t.isUnion()) return t.types.some(failed);
    const ok = checker.getPropertyOfType(t, "ok");
    if (ok === undefined || checker.getPropertyOfType(t, "error") === undefined) return false;
    return checker.typeToString(checker.getTypeOfSymbol(ok)) === "false";
  };
  const carrier = (t: ts.Type): boolean =>
    (t.flags & STRUCTURED) !== 0 && (isResultType(t, checker) || isThenableType(t, checker) || failed(t));
  /** An object type, a default library's aside, with a property whose type is direct and keeps a `Result`. */
  const holder = (t: ts.Type): number => {
    if (t.isUnion()) {
      let bits = 0;
      for (const m of t.types) bits |= holder(m);
      return bits;
    }
    if ((t.flags & ts.TypeFlags.Object) === 0 || t.getCallSignatures().length > 0 || declaredIn(t, LIB)) return 0;
    if (checker.isArrayType(t) || checker.isTupleType(t)) return 0;
    for (const p of checker.getPropertiesOfType(t))
      if ((direct(checker.getTypeOfSymbol(p)) & RESULT) !== 0) return RESULT | DIRECT;
    return 0;
  };
  /** The bits of the direct types among `parts`, and of the object types among them that hold a `Result` in a property. */
  const of = (parts: readonly ts.Type[]): number => {
    let bits = 0;
    for (const p of parts) bits |= direct(p) || holder(p);
    return bits;
  };
  const compute = (t: ts.Type): number => {
    if (isResultType(t, checker)) return RESULT | DIRECT;
    if (isThenableType(t, checker)) {
      const awaited = checker.getAwaitedType(t);
      const inner = awaited === undefined || awaited === t ? 0 : kept(awaited);
      return PROMISE | DIRECT | (inner & RESULT);
    }
    if (t.isUnion()) {
      let bits = failed(t) ? RESULT | DIRECT : 0;
      for (const m of t.types) bits |= direct(m);
      return bits;
    }
    if (failed(t)) return RESULT | DIRECT;
    if ((t.flags & ts.TypeFlags.Object) === 0 || t.getCallSignatures().length > 0) return 0;
    if (checker.isArrayType(t) || checker.isTupleType(t) || container(t)) return of(typeArgumentsOf(t, checker));
    return of(checker.getIndexInfosOfType(t).map((info) => info.type));
  };
  /** `direct` and `kept` pass over a type that can hold no carrier: `any`, `unknown`, a type parameter, a primitive. */
  const plain = (t: ts.Type): boolean => (t.flags & OPAQUE) !== 0 || (t.flags & STRUCTURED) === 0;
  const table = leastBits();
  const directOf = table(compute);
  const keptOf = table((t) => {
    let bits = direct(t);
    if (bits === 0 && t.isUnionOrIntersection()) for (const m of t.types) bits |= kept(m) & ~DIRECT;
    else if (bits === 0 && t.getCallSignatures().length === 0 && !declaredIn(t, LIB)) {
      for (const p of checker.getPropertiesOfType(t)) {
        const pt = checker.getTypeOfSymbol(p);
        if (pt.getCallSignatures().length === 0) bits |= kept(pt) & ~DIRECT;
      }
    }
    return bits;
  });
  function direct(t: ts.Type): number {
    return plain(t) ? 0 : directOf(t);
  }
  function kept(t: ts.Type): number {
    return plain(t) ? 0 : keptOf(t);
  }
  return { direct, kept, carrier, holder };
}
