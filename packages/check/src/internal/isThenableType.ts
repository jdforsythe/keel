import ts from "typescript";

const OPAQUE = ts.TypeFlags.Any | ts.TypeFlags.Unknown;

/** A promise (k.floating Forms): a type with a callable `then` member, or a union holding one; `any` and `unknown` are not. */
export function isThenableType(t: ts.Type, checker: ts.TypeChecker): boolean {
  if ((t.flags & OPAQUE) !== 0) return false;
  if (t.isUnion()) return t.types.some((m) => isThenableType(m, checker));
  const then = checker.getPropertyOfType(t, "then");
  if (then === undefined) return false;
  return checker.getTypeOfSymbol(then).getCallSignatures().length > 0;
}
