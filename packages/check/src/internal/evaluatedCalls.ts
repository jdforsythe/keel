import ts from "typescript";

type Body = ts.SourceFile | ts.SignatureDeclaration | ts.ClassLikeDeclaration;

/** The declaration a callee or a read names, through import aliases: one function, a function-valued `const`, a class. */
function declOf(e: ts.Expression, checker: ts.TypeChecker): ts.Declaration | undefined {
  const node = ts.isPropertyAccessExpression(e) ? e.name : e;
  let sym = checker.getSymbolAtLocation(node);
  if (sym !== undefined && (sym.flags & ts.SymbolFlags.Alias) !== 0) sym = checker.getAliasedSymbol(sym);
  const decls = sym?.declarations ?? [];
  return decls.length === 1 ? decls[0] : sym?.valueDeclaration;
}

/** The body a declaration runs when called, `new`-ed or read: a function, a `const` function, a class, a getter. */
function bodyOf(d: ts.Declaration | undefined): Body | undefined {
  if (d === undefined) return undefined;
  if (ts.isFunctionDeclaration(d) || ts.isMethodDeclaration(d) || ts.isGetAccessorDeclaration(d)) return d;
  if (ts.isClassDeclaration(d) || ts.isClassExpression(d)) return d;
  if (ts.isVariableDeclaration(d) && d.initializer !== undefined) {
    let init = d.initializer;
    while (ts.isParenthesizedExpression(init)) init = init.expression;
    if (ts.isArrowFunction(init) || ts.isFunctionExpression(init) || ts.isClassExpression(init)) return init;
  }
  if (ts.isPropertyAssignment(d)) {
    const init = d.initializer;
    if (ts.isArrowFunction(init) || ts.isFunctionExpression(init)) return init;
  }
  return undefined;
}

const strip = (e: ts.Expression): ts.Expression => (ts.isParenthesizedExpression(e) ? strip(e.expression) : e);

/**
 * The calls that run as the given modules evaluate (k.task At evaluation): those in a module's top level, a class's
 * static block or static field, and in the body of each function evaluation reaches. Evaluation reaches an IIFE, a
 * function given as an argument to a call it reaches, a declaration called, `new`-ed (its constructor and instance
 * fields) or read through a getter, a default parameter of a function it reaches, followed into its declaring file
 * among `files` through imports, and the top level of a module a literal `import('…')` it reaches loads. A body is its
 * own statements: a function nested in it counts only when evaluation reaches it in turn. A callee check cannot
 * resolve to one declaration is left to the run time.
 */
export function evaluatedCalls(
  roots: readonly ts.SourceFile[],
  files: ReadonlyMap<string, ts.SourceFile>,
  checker: ts.TypeChecker,
): Set<ts.CallExpression> {
  const out = new Set<ts.CallExpression>();
  const done = new Set<Body>();
  const queue: Body[] = [...roots];
  const inProject = (n: ts.Node): boolean => files.has(n.getSourceFile().fileName);
  const reach = (b: Body | undefined): void => {
    if (b !== undefined && !done.has(b) && inProject(b)) queue.push(b);
  };
  const walk = (n: ts.Node): void => {
    if (ts.isFunctionLike(n)) {
      // A function literal given as an argument runs with the call (`scope(() => task(…))`); any other waits.
      const p = n.parent;
      if ((ts.isArrowFunction(n) || ts.isFunctionExpression(n)) && (ts.isCallExpression(p) || ts.isNewExpression(p)))
        if (p.arguments?.some((a) => a === n)) reach(n);
      return;
    }
    if (ts.isClassLike(n)) {
      // A class declaration evaluates its static members; its constructor and instance fields wait for `new`.
      for (const m of n.members) {
        if (ts.isClassStaticBlockDeclaration(m)) ts.forEachChild(m, walk);
        else if (ts.isPropertyDeclaration(m) && m.modifiers?.some((x) => x.kind === ts.SyntaxKind.StaticKeyword))
          if (m.initializer !== undefined) walk(m.initializer);
      }
      return;
    }
    if (ts.isCallExpression(n) || ts.isNewExpression(n)) {
      const callee = strip(n.expression);
      if (ts.isCallExpression(n)) out.add(n);
      if (ts.isArrowFunction(callee) || ts.isFunctionExpression(callee) || ts.isClassExpression(callee)) reach(callee);
      else if (n.expression.kind === ts.SyntaxKind.ImportKeyword) {
        const spec = n.arguments?.[0];
        if (spec !== undefined && ts.isStringLiteralLike(spec)) {
          const target = checker.getSymbolAtLocation(spec)?.valueDeclaration?.getSourceFile();
          if (target !== undefined) reach(target);
        }
      } else if (ts.isIdentifier(callee) || ts.isPropertyAccessExpression(callee)) reach(bodyOf(declOf(callee, checker)));
    } else if (ts.isPropertyAccessExpression(n)) {
      const d = declOf(n, checker);
      if (d !== undefined && ts.isGetAccessorDeclaration(d)) reach(d);
    }
    ts.forEachChild(n, walk);
  };
  for (let b = queue.pop(); b !== undefined; b = queue.pop()) {
    if (done.has(b)) continue;
    done.add(b);
    if (ts.isSourceFile(b)) for (const st of b.statements) walk(st);
    else if (ts.isClassLike(b)) {
      // `new K()`: its constructor's parameters and body, and its instance fields.
      for (const m of b.members) {
        if (ts.isConstructorDeclaration(m)) {
          for (const p of m.parameters) ts.forEachChild(p, walk);
          if (m.body !== undefined) ts.forEachChild(m.body, walk);
        } else if (ts.isPropertyDeclaration(m) && !m.modifiers?.some((x) => x.kind === ts.SyntaxKind.StaticKeyword))
          if (m.initializer !== undefined) walk(m.initializer);
      }
    } else {
      for (const p of b.parameters) ts.forEachChild(p, walk);
      const body = "body" in b ? b.body : undefined;
      if (body !== undefined) {
        if (ts.isBlock(body)) ts.forEachChild(body, walk);
        else walk(body);
      }
    }
  }
  return out;
}
