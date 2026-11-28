import ts from "typescript";
import { referencedSymbol } from "./referencedSymbol.ts";

/** Whether `id` is the target of a plain `=` (a write, no read). */
function isWrite(id: ts.Node): boolean {
  let n = id;
  while (ts.isParenthesizedExpression(n.parent)) n = n.parent;
  const p = n.parent;
  return ts.isBinaryExpression(p) && p.operatorToken.kind === ts.SyntaxKind.EqualsToken && p.left === n;
}

/** Whether `id` is the name a declaration gives (a variable, parameter, function or class name), not a reference. */
function named(id: ts.Identifier): boolean {
  const p = id.parent;
  return (
    (ts.isVariableDeclaration(p) ||
      ts.isParameter(p) ||
      ts.isBindingElement(p) ||
      ts.isFunctionDeclaration(p) ||
      ts.isClassDeclaration(p)) &&
    p.name === id
  );
}

/** Whether a binding whose symbol is `s` is read anywhere in `sf`: a reference that is not its declaration or a write. */
function readElsewhere(s: ts.Symbol, sf: ts.SourceFile, checker: ts.TypeChecker, decl: ts.Node | undefined): boolean {
  let found = false;
  const scan = (n: ts.Node): void => {
    if (found) return;
    if (ts.isIdentifier(n) && n !== decl && !isWrite(n) && !named(n) && referencedSymbol(n, checker) === s)
      found = true;
    else ts.forEachChild(n, scan);
  };
  scan(sf);
  return found;
}

/** Whether `e` is a string literal or a template with no substitution. */
const isText = (e: ts.Expression): boolean => ts.isStringLiteral(e) || ts.isNoSubstitutionTemplateLiteral(e);

const EQUALITY = new Set([
  ts.SyntaxKind.EqualsEqualsEqualsToken,
  ts.SyntaxKind.ExclamationEqualsEqualsToken,
  ts.SyntaxKind.EqualsEqualsToken,
  ts.SyntaxKind.ExclamationEqualsToken,
]);

/**
 * Whether the reference `ref` reads its value (k.failures Reading): it is, through the expressions that hold it, a
 * call's argument or callee, returned (a `return`, an arrow's expression body), thrown, or assigned to a property or
 * element, or to a binding something reads; or a `code` reached from it is compared with a string literal or switched
 * on. A path through `void`, or ending in a discarded statement, does not read.
 */
export function readsAt(ref: ts.Node, sf: ts.SourceFile, checker: ts.TypeChecker): boolean {
  let n: ts.Node = ref;
  for (;;) {
    const p = n.parent;
    if (ts.isVoidExpression(p)) return false;
    // A `KeelError`'s `code` compared with a literal or switched on names which failure it is.
    const code = ts.isPropertyAccessExpression(n) && n.name.text === "code";
    if (code && ts.isSwitchStatement(p) && p.expression === n) return true;
    if (code && ts.isBinaryExpression(p) && EQUALITY.has(p.operatorToken.kind))
      return isText(p.left === n ? p.right : p.left);
    if (ts.isCallExpression(p) || ts.isNewExpression(p)) return true;
    if (ts.isReturnStatement(p) || ts.isThrowStatement(p)) return true;
    if (ts.isArrowFunction(p)) return p.body === n;
    if (ts.isBinaryExpression(p) && p.operatorToken.kind === ts.SyntaxKind.EqualsToken && p.right === n) {
      const left = p.left;
      if (!ts.isIdentifier(left)) return true;
      const s = checker.getSymbolAtLocation(left);
      return s !== undefined && readElsewhere(s, sf, checker, left);
    }
    if (ts.isVariableDeclaration(p) && p.initializer === n) {
      if (!ts.isIdentifier(p.name)) return true;
      const s = checker.getSymbolAtLocation(p.name);
      return s !== undefined && readElsewhere(s, sf, checker, p.name);
    }
    if (ts.isStatement(p) || ts.isFunctionLike(p) || ts.isSourceFile(p)) return false;
    n = p;
  }
}
