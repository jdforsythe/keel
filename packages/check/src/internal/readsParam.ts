import ts from "typescript";
import { readsAt } from "./readsAt.ts";

/** The names a parameter binds, each with its node. */
function bound(n: ts.BindingName, out: ts.Identifier[]): void {
  if (ts.isIdentifier(n)) out.push(n);
  else for (const el of n.elements) if (!ts.isOmittedExpression(el)) bound(el.name, out);
}

/**
 * Whether the function `fn` reads its first parameter, the error a handler is given (k.failures Reading): the
 * parameter, or a name a destructuring of it binds, is read (`reads`) somewhere in its body.
 */
export function readsParam(fn: ts.SignatureDeclaration, sf: ts.SourceFile, checker: ts.TypeChecker): boolean {
  const first = fn.parameters[0];
  if (first === undefined) return false;
  const ids: ts.Identifier[] = [];
  bound(first.name, ids);
  const syms = new Set(ids.map((id) => checker.getSymbolAtLocation(id)).filter((s) => s !== undefined));
  const decls = new Set<ts.Node>(ids);
  let found = false;
  const scan = (n: ts.Node): void => {
    if (found) return;
    if (ts.isIdentifier(n) && !decls.has(n)) {
      const s = checker.getSymbolAtLocation(n);
      if (s !== undefined && syms.has(s) && readsAt(n, sf, checker)) found = true;
    }
    ts.forEachChild(n, scan);
  };
  scan(fn);
  return found;
}
