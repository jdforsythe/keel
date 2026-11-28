import ts from "typescript";
import { readsAt } from "./readsAt.ts";
import { referencedSymbol } from "./referencedSymbol.ts";

/** A keel `Result` by shape: a union whose every member has `ok`, one `value` and one `error`. */
function isResult(t: ts.Type, checker: ts.TypeChecker): boolean {
  if (!t.isUnion()) return false;
  const hasOk = t.types.every((m) => checker.getPropertyOfType(m, "ok") !== undefined);
  const hasValue = t.types.some((m) => checker.getPropertyOfType(m, "value") !== undefined);
  const hasError = t.types.some((m) => checker.getPropertyOfType(m, "error") !== undefined);
  return hasOk && hasValue && hasError;
}

/** Whether the declaration's statement exports it (`export const r = …`): its readers are elsewhere. */
function exported(d: ts.VariableDeclaration): boolean {
  const list = d.parent;
  const stmt = ts.isVariableDeclarationList(list) ? list.parent : undefined;
  return (
    stmt !== undefined &&
    ts.isVariableStatement(stmt) &&
    (ts.getCombinedModifierFlags(d) & ts.ModifierFlags.Export) !== 0
  );
}

/** The references of `name`'s binding in `sf`, its declaration aside. */
function refsOf(name: ts.Identifier, sf: ts.SourceFile, checker: ts.TypeChecker): ts.Identifier[] {
  const s = checker.getSymbolAtLocation(name);
  if (s === undefined) return [];
  const out: ts.Identifier[] = [];
  const scan = (n: ts.Node): void => {
    if (ts.isIdentifier(n) && n !== name && referencedSymbol(n, checker) === s) out.push(n);
    ts.forEachChild(n, scan);
  };
  scan(sf);
  return out;
}

/** The property a reference is the object of (`r.ok` → `ok`), if any. */
function member(ref: ts.Node): string | undefined {
  const p = ref.parent;
  return ts.isPropertyAccessExpression(p) && p.expression === ref ? p.name.text : undefined;
}

/**
 * Whether a reference to a bound `Result` reads its failure (k.failures Taking a failure): `r.error` read (Reading),
 * or `r` itself returned, given to a call or written where something reads it; `r.ok` and `r.value` read none.
 */
function readsFailure(ref: ts.Identifier, sf: ts.SourceFile, checker: ts.TypeChecker): boolean {
  const m = member(ref);
  if (m === "ok" || m === "value") return false;
  if (m === "error") return readsAt(ref.parent, sf, checker);
  return readsAt(ref, sf, checker);
}

/**
 * E1453 (k.failures Taking a failure): offsets of each `Result` whose failure nothing reads, flow-insensitive. A
 * binding (`const r = …`, not exported) that is read, but only through `r.ok` or `r.value`, is reported at its name;
 * an object pattern that binds no `error` (and no rest) at the pattern; a `Result` that is no binding, read through
 * `.ok` or `.value` (`(await load()).ok`), at the expression. A binding nothing reads is the unread-binding E1453
 * (`floatingPromises`), not reported here. A parameter is not judged: its `Result` was given to other code (k.failures
 * Sinks).
 */
export function failuresNotRead(sf: ts.SourceFile, checker: ts.TypeChecker): number[] {
  const out: number[] = [];
  const visit = (n: ts.Node): void => {
    if (ts.isVariableDeclaration(n) && n.initializer !== undefined && !exported(n)) {
      if (ts.isIdentifier(n.name) && isResult(checker.getTypeAtLocation(n.name), checker)) {
        const refs = refsOf(n.name, sf, checker);
        if (refs.length > 0 && !refs.some((r) => readsFailure(r, sf, checker))) out.push(n.name.getStart(sf));
      } else if (ts.isObjectBindingPattern(n.name) && isResult(checker.getTypeAtLocation(n.initializer), checker)) {
        const named = n.name.elements.filter(
          (el) => el.dotDotDotToken !== undefined || (el.propertyName ?? el.name).getText(sf) === "error",
        );
        const reads = named.some(
          (el) => ts.isIdentifier(el.name) && refsOf(el.name, sf, checker).some((r) => readsAt(r, sf, checker)),
        );
        if (!reads) out.push(n.name.getStart(sf));
      }
    }
    if (ts.isPropertyAccessExpression(n) && (n.name.text === "ok" || n.name.text === "value")) {
      let e: ts.Expression = n.expression;
      while (ts.isParenthesizedExpression(e)) e = e.expression;
      if (!ts.isIdentifier(e) && !ts.isPropertyAccessExpression(e) && isResult(checker.getTypeAtLocation(e), checker))
        out.push(n.expression.getStart(sf));
    }
    ts.forEachChild(n, visit);
  };
  visit(sf);
  return out;
}
