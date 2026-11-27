import ts from "typescript";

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
    if (ts.isIdentifier(n) && n !== decl && !isWrite(n) && !named(n) && checker.getSymbolAtLocation(n) === s)
      found = true;
    else ts.forEachChild(n, scan);
  };
  scan(sf);
  return found;
}

/**
 * Whether the reference `ref` reads its value (k.failures Reading): it is, through the expressions that hold it, a
 * call's argument or callee, returned (a `return`, an arrow's expression body), thrown, or assigned to a property or
 * element, or to a binding something reads. A path through `void`, or ending in a discarded statement, does not read.
 */
function reads(ref: ts.Node, sf: ts.SourceFile, checker: ts.TypeChecker): boolean {
  let n: ts.Node = ref;
  for (;;) {
    const p = n.parent;
    if (ts.isVoidExpression(p)) return false;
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
      if (s !== undefined && syms.has(s) && reads(n, sf, checker)) found = true;
    }
    ts.forEachChild(n, scan);
  };
  scan(fn);
  return found;
}
