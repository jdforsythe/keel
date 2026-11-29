import ts from "typescript";
import { unsafe } from "./unsafe.ts";

/** The type arguments of a generic type instance (`Map<string, T>`), or none for any other type. */
export function typeArgumentsOf(t: ts.Type, checker: ts.TypeChecker): readonly ts.Type[] {
  const flags: unknown = Reflect.get(t, "objectFlags");
  if ((t.flags & ts.TypeFlags.Object) === 0 || typeof flags !== "number" || (flags & ts.ObjectFlags.Reference) === 0)
    return [];
  return unsafe(
    "the checker gives ObjectFlags.Reference only to TypeReference objects, and its public API declares no narrowing to one",
    () => checker.getTypeArguments(t as ts.TypeReference),
  );
}
