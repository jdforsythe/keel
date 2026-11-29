import ts from "typescript";
import { isResultType as isResult } from "./isResultType.ts";
import { readsAt } from "./readsAt.ts";
import { referencedSymbol } from "./referencedSymbol.ts";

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

/**
 * E1453 (k.failures Taking a failure): offsets of each `Result` no name holds whose failure nothing reads. An object
 * pattern that binds no `error` (and no rest) is reported at the pattern; a `Result` read through `.ok` or `.value`
 * (`(await load()).ok`) at the expression. A name that holds a `Result` is a place, k.stored's (`storedCarriers`): the
 * expressions in `uses`, the uses of a place, are not judged here.
 */
export function failuresNotRead(sf: ts.SourceFile, checker: ts.TypeChecker, uses: ReadonlySet<ts.Node>): number[] {
  const out: number[] = [];
  const visit = (n: ts.Node): void => {
    if (ts.isVariableDeclaration(n) && n.initializer !== undefined && ts.isObjectBindingPattern(n.name)) {
      let init: ts.Expression = n.initializer;
      while (ts.isParenthesizedExpression(init)) init = init.expression;
      if (!uses.has(init) && isResult(checker.getTypeAtLocation(n.initializer), checker)) {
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
      if (
        !ts.isIdentifier(e) &&
        !ts.isPropertyAccessExpression(e) &&
        !uses.has(e) &&
        isResult(checker.getTypeAtLocation(e), checker)
      )
        out.push(n.expression.getStart(sf));
    }
    ts.forEachChild(n, visit);
  };
  visit(sf);
  return out;
}
