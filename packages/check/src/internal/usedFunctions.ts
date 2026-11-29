import ts from "typescript";
import { referencedSymbol } from "./referencedSymbol.ts";

type Fn = ts.FunctionLikeDeclaration;
/** Where a function is used: a node that must itself be in code that counts, or `always` (an export). */
type Site = ts.Node | "always";
/** In place of a member's name: an object that stands inside another object or an array. */
const ANY = "*";

/** `n` where it is a function with a body. */
const asFn = (n: ts.Node): Fn | undefined =>
  (ts.isFunctionDeclaration(n) ||
    ts.isFunctionExpression(n) ||
    ts.isArrowFunction(n) ||
    ts.isMethodDeclaration(n) ||
    ts.isConstructorDeclaration(n) ||
    ts.isGetAccessorDeclaration(n) ||
    ts.isSetAccessorDeclaration(n)) &&
  n.body !== undefined
    ? n
    : undefined;
const isFn = (n: ts.Node): boolean => asFn(n) !== undefined;

const exportedDecl = (n: ts.Node): boolean =>
  ts.canHaveModifiers(n) && ts.getModifiers(n)?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword) === true;

/** The expression `e` stands for where it is written: through parentheses, casts, `!`, and the branches of `?:`, `&&`, `||`, `??` and a comma's last operand. */
function outer(e: ts.Node): ts.Node {
  let n = e;
  for (;;) {
    const p = n.parent;
    if (
      ts.isParenthesizedExpression(p) ||
      ts.isAsExpression(p) ||
      ts.isSatisfiesExpression(p) ||
      ts.isTypeAssertionExpression(p) ||
      ts.isNonNullExpression(p)
    )
      n = p;
    else if (ts.isConditionalExpression(p) && p.condition !== n) n = p;
    else if (
      ts.isBinaryExpression(p) &&
      (p.operatorToken.kind === ts.SyntaxKind.BarBarToken ||
        p.operatorToken.kind === ts.SyntaxKind.QuestionQuestionToken ||
        ((p.operatorToken.kind === ts.SyntaxKind.AmpersandAmpersandToken ||
          p.operatorToken.kind === ts.SyntaxKind.CommaToken) &&
          p.right === n))
    )
      n = p;
    else return n;
  }
}

/**
 * The used functions of a file (k.stored Used functions): `counts(node, home)` says whether `node` is in code that
 * runs, a module's top level or a function that is used; with `home`, a function holding `node`, whether every
 * function between the two is used. A function is used where, in code that counts, it is called (a call inside its own
 * body aside), returned, exported, bound to a name that is used, or given where the type it meets is a function type;
 * a method or a function-valued property where it is called by name, or where its class or object literal is exported,
 * returned or given where the type it meets has that member as a function type.
 */
export function usedFunctions(sf: ts.SourceFile, checker: ts.TypeChecker): (node: ts.Node, home?: ts.Node) => boolean {
  const fns: Fn[] = [];
  const byText = new Map<string, ts.Node[]>();
  const index = (n: ts.Node): void => {
    const fn = asFn(n);
    if (fn !== undefined) fns.push(fn);
    if (ts.isIdentifier(n) || ts.isPrivateIdentifier(n)) {
      const list = byText.get(n.text);
      if (list === undefined) byText.set(n.text, [n]);
      else list.push(n);
    }
    ts.forEachChild(n, index);
  };
  index(sf);
  const symbolAt = (id: ts.Node): ts.Symbol | undefined => {
    if (ts.isIdentifier(id) && ts.isExportSpecifier(id.parent))
      return checker.getExportSpecifierLocalTargetSymbol(id.parent);
    return ts.isIdentifier(id) ? referencedSymbol(id, checker) : checker.getSymbolAtLocation(id);
  };
  const refsOf = new Map<ts.Symbol, ts.Node[]>();
  /** The references of `sym` in the file, the names that declare it aside. */
  const refs = (sym: ts.Symbol): ts.Node[] => {
    const known = refsOf.get(sym);
    if (known !== undefined) return known;
    const declared = new Set<ts.Node>();
    for (const d of sym.declarations ?? []) {
      const name = ts.getNameOfDeclaration(d);
      if (name !== undefined) declared.add(name);
    }
    const out = (byText.get(sym.getName()) ?? []).filter((id) => !declared.has(id) && symbolAt(id) === sym);
    refsOf.set(sym, out);
    return out;
  };
  /** The type `e` meets, where it is one a function or an object can be given to: `any` and `unknown` are none. */
  const met = (e: ts.Expression): ts.Type | undefined => {
    const t = checker.getContextualType(e);
    if (t === undefined || (t.flags & (ts.TypeFlags.Any | ts.TypeFlags.Unknown)) !== 0) return undefined;
    return checker.getNonNullableType(t);
  };
  const parts = (t: ts.Type): readonly ts.Type[] => {
    const target = checker.getApparentType(t);
    return target.isUnion() ? target.types : [target];
  };
  const generic = (t: ts.Type): boolean => (t.flags & ts.TypeFlags.TypeParameter) !== 0;
  /**
   * Whether the type `e` meets takes what stands there: for a function (`member` absent) a function type as
   * k.floating 3 reads one, `Function` among them; for an object, a type with the member `member` as a function type
   * or an index signature of one; for an object inside another (`ANY`), any type. A type parameter takes each.
   */
  const given = (e: ts.Node, member: string | undefined): boolean => {
    if (!ts.isExpression(e)) return false;
    const t = met(e);
    if (t === undefined) return false;
    if (member === ANY || generic(t)) return true;
    if (member === undefined)
      return parts(t).some((m) => m.getCallSignatures().length > 0 || m.getSymbol()?.getName() === "Function");
    return parts(t).some((m) => {
      const prop = checker.getPropertyOfType(m, member);
      if (prop !== undefined) return checker.getTypeOfSymbolAtLocation(prop, e).getCallSignatures().length > 0;
      return checker.getIndexInfosOfType(m).some((info) => info.type.getCallSignatures().length > 0);
    });
  };
  const sitesOf = new Map<Fn, Site[]>();
  /** The sites where a value written at `e` is used: a function, or with `member` an object that holds that member. */
  const valueSites = (e: ts.Node, out: Site[], seen: Set<ts.Symbol>, member?: string): void => {
    const n = outer(e);
    const p = n.parent;
    if (ts.isCallExpression(p) || ts.isNewExpression(p)) {
      if (p.expression === n) {
        if (member === undefined) out.push(p);
      } else if (given(n, member)) out.push(p);
    } else if (ts.isReturnStatement(p) || ts.isYieldExpression(p) || (ts.isArrowFunction(p) && p.body === n)) {
      out.push(p);
    } else if (ts.isExportAssignment(p)) {
      out.push("always");
    } else if (ts.isVariableDeclaration(p) && p.initializer === n && ts.isIdentifier(p.name)) {
      const list = p.parent;
      if (ts.isVariableDeclarationList(list) && exportedDecl(list.parent)) out.push("always");
      const sym = checker.getSymbolAtLocation(p.name);
      if (sym !== undefined) nameSites(sym, out, seen, member);
    } else if (ts.isBinaryExpression(p) && p.operatorToken.kind === ts.SyntaxKind.EqualsToken && p.right === n) {
      const sym = ts.isIdentifier(p.left) ? checker.getSymbolAtLocation(p.left) : undefined;
      if (sym !== undefined) nameSites(sym, out, seen, member);
      else if (given(n, member)) out.push(p);
    } else if (ts.isJsxExpression(p) || ts.isJsxSpreadAttribute(p)) {
      if (given(n, member)) out.push(p);
    } else if (
      (ts.isPropertyAssignment(p) || ts.isShorthandPropertyAssignment(p) || ts.isSpreadAssignment(p)) &&
      ts.isObjectLiteralExpression(p.parent)
    ) {
      if (given(n, member)) out.push(p);
      else if (member === undefined && !ts.isSpreadAssignment(p)) memberSites(p, p.parent, out, seen);
      else valueSites(p.parent, out, seen, ANY);
    } else if (ts.isArrayLiteralExpression(p) || ts.isSpreadElement(p)) {
      if (given(n, member)) out.push(p);
      else valueSites(ts.isSpreadElement(p) ? p.parent : p, out, seen, ANY);
    } else if (member === undefined && ts.isPropertyDeclaration(p) && p.initializer === n) {
      memberSites(p, p.parent, out, seen);
    } else if (member !== undefined && ts.isElementAccessExpression(p) && p.expression === n) {
      // `table[key]()`: a member reached by a computed name.
      out.push(p);
    }
  };
  /** The sites where a name bound to a function, or to an object holding the member `member`, is used. */
  const nameSites = (sym: ts.Symbol, out: Site[], seen: Set<ts.Symbol>, member?: string): void => {
    if (seen.has(sym)) return;
    seen.add(sym);
    for (const ref of refs(sym)) {
      if (ts.isExportSpecifier(ref.parent)) out.push("always");
      else valueSites(ref, out, seen, member);
    }
  };
  /** The sites where a member of an object literal or a class is used: called by name, or its holder exported, returned or given. */
  const memberSites = (
    m: ts.ObjectLiteralElementLike | ts.ClassElement,
    holder: ts.ObjectLiteralExpression | ts.ClassLikeDeclaration,
    out: Site[],
    seen: Set<ts.Symbol>,
  ): void => {
    const name = m.name;
    const text = name !== undefined && (ts.isIdentifier(name) || ts.isPrivateIdentifier(name)) ? name.text : undefined;
    const own = name === undefined ? undefined : checker.getSymbolAtLocation(name);
    // A member met again on the way (`{ k: o.x, x: o.k }`) adds no site.
    if (own !== undefined) {
      if (seen.has(own)) return;
      seen.add(own);
    }
    if (text !== undefined) {
      // Called by name: `x.m` in a position that uses a function. A name the checker gives to another member with a
      // body in this file is that member's.
      for (const ref of byText.get(text) ?? []) {
        const p = ref.parent;
        if (!ts.isPropertyAccessExpression(p) || p.name !== ref) continue;
        const sym = checker.getSymbolAtLocation(ref);
        const other =
          sym !== own &&
          (sym?.declarations ?? []).some(
            (d) =>
              d.getSourceFile() === sf &&
              d !== m &&
              (isFn(d) || ts.isPropertyAssignment(d) || ts.isPropertyDeclaration(d)),
          );
        if (other) continue;
        if (ts.isGetAccessorDeclaration(m) || ts.isSetAccessorDeclaration(m)) out.push(p);
        else valueSites(p, out, new Set(seen));
      }
    }
    if (text === undefined) return;
    if (ts.isObjectLiteralExpression(holder)) valueSites(holder, out, seen, text);
    else {
      if (exportedDecl(holder)) out.push("always");
      const sym = holder.name === undefined ? undefined : checker.getSymbolAtLocation(holder.name);
      if (sym === undefined) valueSites(holder, out, seen, text);
      else
        for (const ref of refs(sym)) {
          if (ts.isExportSpecifier(ref.parent) || ts.isExportAssignment(ref.parent)) out.push("always");
          else if (ts.isNewExpression(ref.parent) && ref.parent.expression === ref)
            valueSites(ref.parent, out, seen, text);
          else if (ts.isExpression(ref) && !ts.isTypeOfExpression(ref.parent)) valueSites(ref, out, seen, text);
        }
    }
  };
  const sites = (fn: Fn): Site[] => {
    const known = sitesOf.get(fn);
    if (known !== undefined) return known;
    const out: Site[] = [];
    const seen = new Set<ts.Symbol>();
    if (ts.isFunctionDeclaration(fn)) {
      if (exportedDecl(fn)) out.push("always");
      const sym = fn.name === undefined ? undefined : checker.getSymbolAtLocation(fn.name);
      if (sym !== undefined) nameSites(sym, out, seen);
    } else if (ts.isConstructorDeclaration(fn)) {
      const cls = fn.parent;
      if (exportedDecl(cls)) out.push("always");
      const sym = cls.name === undefined ? undefined : checker.getSymbolAtLocation(cls.name);
      if (sym !== undefined)
        for (const ref of refs(sym)) {
          if (ts.isExportSpecifier(ref.parent) || ts.isExportAssignment(ref.parent)) out.push("always");
          else if (ts.isNewExpression(ref.parent) || ts.isHeritageClause(ref.parent.parent)) out.push(ref);
        }
    } else if (ts.isMethodDeclaration(fn) || ts.isGetAccessorDeclaration(fn) || ts.isSetAccessorDeclaration(fn)) {
      const holder = fn.parent;
      if (ts.isClassLike(holder) || ts.isObjectLiteralExpression(holder)) memberSites(fn, holder, out, seen);
    } else valueSites(fn, out, seen);
    sitesOf.set(fn, out);
    return out;
  };
  const holderOf = new Map<ts.Node, Fn | undefined>();
  /** The function whose body holds `n`, if any. */
  const holder = (n: ts.Node): Fn | undefined => {
    if (holderOf.has(n)) return holderOf.get(n);
    let found: Fn | undefined;
    for (let p: ts.Node | undefined = n.parent; p !== undefined && found === undefined; p = p.parent) found = asFn(p);
    holderOf.set(n, found);
    return found;
  };
  const within = (n: ts.Node, fn: Fn): boolean => n.pos >= fn.pos && n.end <= fn.end;
  let used: Set<Fn> | undefined;
  const settle = (): Set<Fn> => {
    const out = new Set<Fn>();
    const counts = (n: ts.Node): boolean => {
      for (let f = holder(n); f !== undefined; f = holder(f)) if (!out.has(f)) return false;
      return true;
    };
    for (let grew = true; grew; ) {
      grew = false;
      for (const fn of fns) {
        if (out.has(fn)) continue;
        if (sites(fn).some((s) => s === "always" || (!within(s, fn) && counts(s)))) {
          out.add(fn);
          grew = true;
        }
      }
    }
    return out;
  };
  return (node, home) => {
    used ??= settle();
    for (let f = holder(node); f !== undefined && f !== home; f = holder(f)) if (!used.has(f)) return false;
    return true;
  };
}
