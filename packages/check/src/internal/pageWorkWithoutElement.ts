import ts from "typescript";

/** The declaration `sym` names, through import aliases. */
function declOf(sym: ts.Symbol | undefined, checker: ts.TypeChecker): ts.Declaration | undefined {
  const s = sym !== undefined && (sym.flags & ts.SymbolFlags.Alias) !== 0 ? checker.getAliasedSymbol(sym) : sym;
  return s?.valueDeclaration ?? s?.declarations?.[0];
}

/** Whether `call`'s callee is `name` of the kernel package whose folder `pkg` matches (`@keel/router`'s `manifest`). */
function isKernel(call: ts.CallExpression, checker: ts.TypeChecker, name: string, pkg: RegExp): boolean {
  const d = declOf(checker.getSymbolAtLocation(call.expression), checker);
  return d !== undefined && ts.isFunctionDeclaration(d) && d.name?.text === name && pkg.test(d.getSourceFile().fileName);
}

const ROUTER = /[\\/]router[\\/]/;
const REACTIVE = /[\\/]reactive[\\/]/;

/** A function a route binding's `component` names: a declaration, or a `const` holding an arrow or function. */
function componentFn(e: ts.Expression, checker: ts.TypeChecker): ts.FunctionLikeDeclaration | undefined {
  const d = declOf(checker.getSymbolAtLocation(e), checker);
  if (d === undefined) return undefined;
  if (ts.isFunctionDeclaration(d)) return d;
  if (ts.isExportAssignment(d) && (ts.isArrowFunction(d.expression) || ts.isFunctionExpression(d.expression)))
    return d.expression;
  if (ts.isVariableDeclaration(d) && d.initializer !== undefined)
    if (ts.isArrowFunction(d.initializer) || ts.isFunctionExpression(d.initializer)) return d.initializer;
  return undefined;
}

/** Whether `e` renders no element: `null`, `undefined`, `void`, a string, number or template literal. */
function noElement(e: ts.Expression | undefined): boolean {
  let x = e;
  while (x !== undefined && ts.isParenthesizedExpression(x)) x = x.expression;
  return (
    x === undefined ||
    x.kind === ts.SyntaxKind.NullKeyword ||
    (ts.isIdentifier(x) && x.text === "undefined") ||
    ts.isVoidExpression(x) ||
    ts.isStringLiteralLike(x) ||
    ts.isNumericLiteral(x) ||
    ts.isTemplateExpression(x)
  );
}

/** Whether `fn`'s own body (not a nested function's) calls `effect` or `task`, and every value it returns is no element. */
function pageWorkWithNoElement(fn: ts.FunctionLikeDeclaration, checker: ts.TypeChecker): boolean {
  const body = fn.body;
  if (body === undefined) return false;
  if (!ts.isBlock(body)) return false;
  let work = false;
  let element = false;
  const visit = (n: ts.Node): void => {
    if (n !== body && ts.isFunctionLike(n)) return;
    if (
      ts.isCallExpression(n) &&
      (isKernel(n, checker, "effect", REACTIVE) || isKernel(n, checker, "task", REACTIVE))
    )
      work = true;
    if (ts.isReturnStatement(n) && !noElement(n.expression)) element = true;
    ts.forEachChild(n, visit);
  };
  visit(body);
  return work && !element;
}

/**
 * E1259 at check (k.runtime Page work): each route component a `manifest(` call of `@keel/router` in `files` binds by
 * name whose own body calls `effect` or `task` and whose every `return` gives no element (`null`, `undefined`, a
 * primitive literal, or none), so its level has page work and no element to carry `data-k-island`. File name to the
 * offsets of the component's name.
 */
export function pageWorkWithoutElement(
  files: ReadonlyMap<string, ts.SourceFile>,
  checker: ts.TypeChecker,
): ReadonlyMap<string, readonly number[]> {
  const out = new Map<string, number[]>();
  const seen = new Set<ts.Node>();
  for (const sf of files.values()) {
    const visit = (n: ts.Node): void => {
      if (ts.isCallExpression(n) && isKernel(n, checker, "manifest", ROUTER)) {
        const table = n.arguments[1];
        if (table !== undefined && ts.isObjectLiteralExpression(table))
          for (const entry of table.properties) {
            if (!ts.isPropertyAssignment(entry) || !ts.isObjectLiteralExpression(entry.initializer)) continue;
            for (const p of entry.initializer.properties) {
              if (!ts.isPropertyAssignment(p) || p.name.getText(sf) !== "component") continue;
              const fn = componentFn(p.initializer, checker);
              if (fn === undefined || seen.has(fn) || !pageWorkWithNoElement(fn, checker)) continue;
              seen.add(fn);
              const own = fn.getSourceFile();
              const name = fn.name ?? fn;
              const at = out.get(own.fileName) ?? [];
              at.push(name.getStart(own));
              out.set(own.fileName, at);
            }
          }
      }
      ts.forEachChild(n, visit);
    };
    visit(sf);
  }
  return out;
}
