import type ts from "typescript";

/** A keel `Result` by shape (as E1453 reads one): a union whose every member has `ok`, one `value` and one `error`. */
export function isResultType(t: ts.Type, checker: ts.TypeChecker): boolean {
  if (!t.isUnion()) return false;
  const hasOk = t.types.every((m) => checker.getPropertyOfType(m, "ok") !== undefined);
  const hasValue = t.types.some((m) => checker.getPropertyOfType(m, "value") !== undefined);
  const hasError = t.types.some((m) => checker.getPropertyOfType(m, "error") !== undefined);
  return hasOk && hasValue && hasError;
}
