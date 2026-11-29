import ts from "typescript";
import { typeArgumentsOf } from "../../unsafe/typeArgumentsOf.ts";
import { FAILURE_NOT_READ } from "./FAILURE_NOT_READ.ts";
import type { Floating } from "./Floating.ts";
import { RESULT_DISCARDED } from "./RESULT_DISCARDED.ts";
import type { Stored } from "./Stored.ts";
import { carrierKinds } from "./carrierKinds.ts";
import { isTested } from "./isTested.ts";
import { isThenableType } from "./isThenableType.ts";
import { levels } from "./levels.ts";
import { readsAt } from "./readsAt.ts";
import { referencedSymbol } from "./referencedSymbol.ts";
import { usedFunctions } from "./usedFunctions.ts";

const PROMISE = 1;
const RESULT = 2;
type Kind = typeof PROMISE | typeof RESULT;

const STATEMENT = "promise not awaited, returned or passed on";
const TESTED = "promise tested, not awaited: const p = f(); if (p) await p";
const STORED = "promise stored, never awaited: await it, return it or give it to an owner";
const EXPORTED = "promise exported, never awaited here: export a function that returns it";
const RESULT_EXPORTED = "Result exported, failure not read here: export a function that returns it";
const PARAMETER = "promise parameter never awaited: await it or return it, or take only what is read";
const RESULT_PARAMETER = "Result parameter not read: read its error or return it, or take only what is read";
/** A carrier where the type it meets keeps none (k.given Lost), by where it stands: an argument, a return, a name. */
const LOST = {
  given: [
    "promise given where its type is lost: await it, or type the parameter as a promise",
    "Result given where its type is lost: read its error, or type the parameter as a Result",
  ],
  returned: [
    "promise returned where its type is lost: await it, or type the return as a promise",
    "Result returned where its type is lost: read its error, or type the return as a Result",
  ],
  stored: [
    "promise stored where its type is lost: await it, or type the name as a promise",
    "Result stored where its type is lost: read its error, or type the name as a Result",
  ],
} as const;
type How = keyof typeof LOST;
/** A function that meets a function type with a carrier parameter and declares none for it (k.given Parameters). */
const UNDECLARED = [
  "function takes a promise and declares no parameter: declare it, then await or return it",
  "function takes a Result and declares no parameter: declare it, then read its error",
] as const;
const LIB = /[\\/]typescript[\\/]lib[\\/]/;
const STORE = /[\\/]store[\\/]/;

/** What may hold a carrier (k.stored Places): a name, a parameter (or a property of one), a field, a callback's parameter. */
type Place = {
  /** Where it is declared and reported. */
  readonly id: ts.Node;
  readonly sym: ts.Symbol;
  readonly kind: Kind;
  readonly form: "name" | "param" | "field" | "callback";
  /** For an object-typed parameter, the properties that lead to the carrier. */
  readonly path: readonly string[];
  exported: boolean;
  /** Whether this code puts a carrier in it: a collection nothing is stored into drops nothing. */
  stored: boolean;
  read: boolean;
  uses: number;
  tests: number;
  /** The places a use moves it to (k.stored Reads 5 and 6). */
  readonly moves: Place[];
  /** The callback parameters that take its elements (Reads 7). */
  readonly feeds: Place[];
  /** Read in a position other than a return: what a function given by name to a method must have (Reads 7). */
  taken: boolean;
};

/** A value on its way: a use of a place, or a value made here (a call, a `new`, a literal holding one). */
type Origin = {
  readonly kind: Kind;
  readonly place: Place | undefined;
  /** A `new` or a `signal` given no carrier: it holds none yet. */
  readonly empty: boolean;
  /** Whether a read found here counts (k.stored Used functions). */
  readonly live: boolean;
  /** A call that carried an argument on: an object made here. */
  readonly carried: boolean;
};

type Outcome =
  | { readonly t: "read"; readonly returned?: true }
  | { readonly t: "move"; readonly to: readonly Place[] }
  | { readonly t: "lost"; readonly at: ts.Node; readonly how: How }
  | { readonly t: "none"; readonly at: ts.Node; readonly tested: boolean; readonly quiet: boolean }
  | { readonly t: "exported"; readonly at: ts.Node }
  | { readonly t: "skip" };

const READ: Outcome = { t: "read" };
const RETURNED: Outcome = { t: "read", returned: true };
const SKIP: Outcome = { t: "skip" };

const ASSIGNS = new Set([
  ts.SyntaxKind.EqualsToken,
  ts.SyntaxKind.BarBarEqualsToken,
  ts.SyntaxKind.AmpersandAmpersandEqualsToken,
  ts.SyntaxKind.QuestionQuestionEqualsToken,
]);
const COMPOUND = new Set([
  ts.SyntaxKind.PlusEqualsToken,
  ts.SyntaxKind.MinusEqualsToken,
  ts.SyntaxKind.AsteriskEqualsToken,
  ts.SyntaxKind.SlashEqualsToken,
]);

type Literal = ts.ArrowFunction | ts.FunctionExpression;
/** `n` where it is a function literal. */
const fnLiteral = (n: ts.Node): Literal | undefined =>
  ts.isArrowFunction(n) || ts.isFunctionExpression(n) ? n : undefined;

/** Through parentheses, casts and `!`: an expression is read by its operand's type (k.stored Keeps). */
function operand(e: ts.Expression): ts.Expression {
  let x = e;
  while (
    ts.isParenthesizedExpression(x) ||
    ts.isAsExpression(x) ||
    ts.isSatisfiesExpression(x) ||
    ts.isTypeAssertionExpression(x) ||
    ts.isNonNullExpression(x)
  )
    x = x.expression;
  return x;
}

/** The names a binding declares, each with its own node. */
function names(n: ts.BindingName, out: ts.Identifier[]): void {
  if (ts.isIdentifier(n)) out.push(n);
  else for (const el of n.elements) if (!ts.isOmittedExpression(el)) names(el.name, out);
}

/** Whether a variable statement, a class or a function carries `export`. */
const exportedDecl = (n: ts.Node): boolean =>
  ts.canHaveModifiers(n) && ts.getModifiers(n)?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword) === true;

/** The statement a variable declaration is part of, if it is one of a `const`, `let` or `var` statement. */
function statementOf(d: ts.VariableDeclaration): ts.VariableStatement | undefined {
  const list = d.parent;
  return ts.isVariableDeclarationList(list) && ts.isVariableStatement(list.parent) ? list.parent : undefined;
}

/**
 * Whether `n` is a leaf of an expression statement's value as k.floating 1 reads one: through parentheses, `void`,
 * comma operands, the branches of `?:`, `&&`, `||` and `??`, and an object literal's property values.
 */
function statementLeaf(n: ts.Node): boolean {
  let x = n;
  for (;;) {
    const p = x.parent;
    if (ts.isExpressionStatement(p)) return true;
    if (ts.isParenthesizedExpression(p) || ts.isVoidExpression(p)) x = p;
    else if (ts.isConditionalExpression(p) && p.condition !== x) x = p;
    else if (
      ts.isBinaryExpression(p) &&
      (p.operatorToken.kind === ts.SyntaxKind.CommaToken ||
        p.operatorToken.kind === ts.SyntaxKind.AmpersandAmpersandToken ||
        p.operatorToken.kind === ts.SyntaxKind.BarBarToken ||
        p.operatorToken.kind === ts.SyntaxKind.QuestionQuestionToken)
    )
      x = p;
    else if (ts.isPropertyAssignment(p) && ts.isObjectLiteralExpression(p.parent)) x = p.parent;
    else return false;
  }
}

/** The function whose body or parameter list holds `n`, if any. */
function homeOf(n: ts.Node): ts.Node | undefined {
  let p: ts.Node | undefined = n.parent;
  while (p !== undefined && !ts.isFunctionLike(p)) p = p.parent;
  return p;
}

/**
 * k.stored and k.given: the stored promises and `Result`s of one file whose outcome nothing reads, and the made values
 * given where their type is lost. A place is a name, a parameter (or a carrier property of an object-typed one), a
 * field, or a name bound to an object made here; a use of one reads its outcome in the seven positions of k.stored
 * Reads, in the function that declares the place or a used function inside it; the places with a read are a least
 * set over the moves between places. A value that still keeps a `Result` where a statement ends is discarded there, and
 * a function that meets a function type with a parameter of direct type and declares none for it is reported at the
 * function. `owned` says which files' types make a parameter's properties places.
 */
export function storedCarriers(
  sf: ts.SourceFile,
  checker: ts.TypeChecker,
  owned: (fileName: string) => boolean,
): Stored {
  const types = carrierKinds(checker);
  const typeOf = (n: ts.Node): ts.Type => checker.getTypeAtLocation(n);
  const kindOf = (bits: number): Kind => ((bits & RESULT) !== 0 ? RESULT : PROMISE);
  const places = new Map<ts.Symbol, Place[]>();
  const queue: Place[] = [];
  const byText = new Map<string, ts.Node[]>();
  const calls: (ts.CallExpression | ts.NewExpression)[] = [];
  const uses = new Set<ts.Node>();
  const continued = new Set<ts.Node>();
  const carried = new Map<ts.Node, Kind>();
  const late: ts.Node[] = [];
  let walked = false;
  const pending: { readonly origin: ts.Node; readonly diag: Floating; readonly fed: readonly Place[] }[] = [];
  /** The callback parameters the value being followed fed (Reads 7), for a value no place holds. */
  let fed: Place[] = [];
  const found: Floating[] = [];

  const add = (
    sym: ts.Symbol,
    id: ts.Node,
    bits: number,
    form: Place["form"],
    stored: boolean,
    path: readonly string[] = [],
  ): Place => {
    const p: Place = {
      id,
      sym,
      kind: kindOf(bits),
      form,
      path,
      exported: false,
      stored,
      read: false,
      uses: 0,
      tests: 0,
      moves: [],
      feeds: [],
      taken: false,
    };
    const list = places.get(sym);
    if (list === undefined) places.set(sym, [p]);
    else list.push(p);
    queue.push(p);
    return p;
  };
  /** The place a symbol names, where it is one place (a parameter's properties are several). */
  const placeOf = (sym: ts.Symbol | undefined): Place | undefined => {
    const list = sym === undefined ? undefined : places.get(sym);
    return list !== undefined && list.length === 1 && list[0]?.path.length === 0 ? list[0] : undefined;
  };

  /** A value that holds no carrier yet: an empty literal, `null`, `undefined`, a `new` or a `signal` given none. */
  const emptyMaker = (e: ts.Expression): boolean => {
    const x = operand(e);
    if (ts.isArrayLiteralExpression(x)) return x.elements.length === 0;
    if (ts.isObjectLiteralExpression(x)) return x.properties.length === 0;
    if (x.kind === ts.SyntaxKind.NullKeyword || (ts.isIdentifier(x) && x.text === "undefined")) return true;
    if (!ts.isNewExpression(x) && !ts.isCallExpression(x)) return false;
    const t = typeOf(x);
    if (types.carrier(t)) return false;
    if (ts.isCallExpression(x) && t.getSymbol()?.getName() !== "Signal") return false;
    return (x.arguments ?? []).every((a) => types.kept(typeOf(a)) === 0);
  };

  /** Whether an object type is declared in a file E1456 reads: an interface, an alias, a class, a type written in place. */
  const ownedObject = (t: ts.Type): boolean => {
    if ((t.flags & ts.TypeFlags.Object) === 0 || t.getCallSignatures().length > 0) return false;
    const decls = t.getSymbol()?.declarations;
    return decls !== undefined && decls.length > 0 && decls.every((d) => owned(d.getSourceFile().fileName));
  };
  type Paths = readonly (readonly [readonly string[], number])[];
  const pathsOf = new Map<ts.Type, Paths>();
  /** The types the walk of `carrierPaths` is inside, and the levels of each declaration among them. */
  const onPath = new Set<ts.Type>();
  const pathLevels = levels();
  /**
   * The carrier properties of an owned object type, through such types: a type on the way is not entered again, and
   * one declaration's object types five deep at most (k.given Parameters). What a walk found whole, with no type cut
   * short on its way, is kept for the next.
   */
  const carrierPaths = (t: ts.Type): { readonly paths: Paths; readonly cut: boolean } => {
    const known = pathsOf.get(t);
    if (known !== undefined) return { paths: known, cut: false };
    if (!ownedObject(t) || types.direct(t) !== 0) return { paths: [], cut: false };
    if (onPath.has(t) || !pathLevels.enter(t)) return { paths: [], cut: true };
    onPath.add(t);
    const out: (readonly [readonly string[], number])[] = [];
    let cut = false;
    for (const prop of checker.getPropertiesOfType(t)) {
      const pt = checker.getTypeOfSymbol(prop);
      if (types.carrier(pt)) out.push([[prop.getName()], types.direct(pt)]);
      else if (types.kept(pt) !== 0) {
        // `kept` reads at least what this walk reads: a type that keeps none holds no carrier property.
        const inner = carrierPaths(checker.getNonNullableType(pt));
        cut ||= inner.cut;
        for (const [rest, bits] of inner.paths) out.push([[prop.getName(), ...rest], bits]);
      }
    }
    onPath.delete(t);
    pathLevels.leave(t);
    if (!cut) pathsOf.set(t, out);
    return { paths: out, cut };
  };

  /**
   * The signature of the function type a function meets, where that type is not the default library's: a literal by
   * its contextual type, an object literal's method by the type the literal meets, a class's method by a type its
   * class implements or extends.
   */
  const metSignature = (fn: ts.Node): ts.Signature | undefined => {
    let t: ts.Type | undefined;
    if (ts.isArrowFunction(fn) || ts.isFunctionExpression(fn)) t = checker.getContextualType(fn);
    else if (ts.isMethodDeclaration(fn) && ts.isIdentifier(fn.name)) {
      const holder = fn.parent;
      const name = fn.name.text;
      const member = (of: ts.Type | undefined): ts.Type | undefined => {
        if (of === undefined) return undefined;
        const prop = checker.getPropertyOfType(checker.getNonNullableType(of), name);
        return prop === undefined ? undefined : checker.getTypeOfSymbolAtLocation(prop, fn);
      };
      if (ts.isObjectLiteralExpression(holder)) t = member(checker.getContextualType(holder));
      else
        for (const clause of holder.heritageClauses ?? [])
          for (const base of clause.types) t ??= member(checker.getTypeAtLocation(base));
    }
    if (t === undefined) return undefined;
    const sigs = checker.getNonNullableType(t).getCallSignatures();
    const sig = sigs.length === 1 ? sigs[0] : undefined;
    const decl = sig?.getDeclaration();
    if (sig === undefined || decl === undefined || decl === fn || LIB.test(decl.getSourceFile().fileName))
      return undefined;
    return sig;
  };
  /** A function that meets a function type with a parameter of direct type and declares no parameter there: reported at the function. */
  const undeclared = (fn: ts.ArrowFunction | ts.FunctionExpression | ts.MethodDeclaration): void => {
    if (fn.body === undefined || fn.parameters.some((p) => p.dotDotDotToken !== undefined)) return;
    const sig = metSignature(fn);
    if (sig === undefined) return;
    const own = fn.parameters.filter((p) => !(ts.isIdentifier(p.name) && p.name.text === "this")).length;
    let bits = 0;
    sig.getParameters().forEach((p, i) => {
      if (i >= own) bits |= types.direct(checker.getTypeOfSymbolAtLocation(p, fn));
    });
    if (bits === 0) return;
    const result = (bits & RESULT) !== 0;
    found.push({
      code: result ? "E1453" : "E1456",
      at: fn.getStart(sf),
      message: UNDECLARED[result ? 1 : 0],
      fix: null,
      see: "k.given",
    });
  };

  /** A parameter of a function with a body: a place when its written type is direct, or for each carrier property of an owned object type. */
  const parameter = (p: ts.ParameterDeclaration): void => {
    if (ts.getModifiers(p) !== undefined) return;
    const fn = p.parent;
    if (!ts.isFunctionLike(fn) || !("body" in fn) || fn.body === undefined) return;
    if (p.type === undefined) {
      if (!ts.isIdentifier(p.name) || p.name.text === "this") return;
      // A default value is a stored value; a parameter typed by the function type the function meets is judged as written.
      const bits =
        p.initializer !== undefined
          ? types.direct(typeOf(operand(p.initializer)))
          : metSignature(fn) === undefined
            ? 0
            : types.direct(typeOf(p.name));
      const sym = bits === 0 ? undefined : checker.getSymbolAtLocation(p.name);
      if (sym !== undefined) add(sym, p.name, bits, "param", true);
      return;
    }
    const t = checker.getTypeFromTypeNode(p.type);
    const bits = types.direct(t);
    if (ts.isIdentifier(p.name)) {
      if (p.name.text === "this") return;
      const sym = checker.getSymbolAtLocation(p.name);
      if (sym === undefined) return;
      if (bits !== 0) add(sym, p.name, bits, "param", true);
      else for (const [path, b] of carrierPaths(t).paths) add(sym, p.name, b, "param", true, path);
      return;
    }
    if (bits !== 0 || !ts.isObjectBindingPattern(p.name)) return;
    const bind = (pattern: ts.ObjectBindingPattern, path: readonly string[], b: number): void => {
      if (pattern.elements.some((el) => el.dotDotDotToken !== undefined)) return;
      const el = pattern.elements.find((x) => (x.propertyName ?? x.name).getText(sf) === path[0]);
      if (el === undefined) {
        // The pattern binds no name for it: nothing in the function can read it.
        const anchor = checker.getSymbolAtLocation(p.name) ?? checker.getSymbolAtLocation(fn.name ?? p.name);
        if (anchor !== undefined) add(anchor, p.name, b, "param", true, ["", ...path]);
      } else if (ts.isObjectBindingPattern(el.name)) bind(el.name, path.slice(1), b);
      else if (ts.isIdentifier(el.name) && path.length === 1) {
        const sym = checker.getSymbolAtLocation(el.name);
        if (sym !== undefined) add(sym, el.name, b, "param", true);
      }
    };
    for (const [path, b] of carrierPaths(t).paths) bind(p.name, path, b);
  };

  /** A `const`, `let` or `var` name, a destructured name or a `for…of` name whose declared or initializer's type is direct. */
  const variable = (d: ts.VariableDeclaration): void => {
    if ((ts.getCombinedModifierFlags(d) & ts.ModifierFlags.Ambient) !== 0) return;
    if (ts.isCatchClause(d.parent)) return;
    const statement = statementOf(d);
    const exported = statement !== undefined && exportedDecl(statement);
    if (!ts.isIdentifier(d.name)) {
      const ids: ts.Identifier[] = [];
      names(d.name, ids);
      for (const id of ids) {
        const bits = types.direct(typeOf(id));
        const sym = bits === 0 ? undefined : checker.getSymbolAtLocation(id);
        if (sym !== undefined) add(sym, id, bits, "name", true).exported = exported;
      }
      return;
    }
    // A written type decides; with none, the initializer's own type does, read through a cast.
    const bits =
      d.type !== undefined || d.initializer === undefined
        ? types.direct(typeOf(d.name))
        : types.direct(typeOf(operand(d.initializer)));
    const sym = checker.getSymbolAtLocation(d.name);
    if (sym === undefined) return;
    if (bits === 0) {
      // An object literal under a written type that keeps a carrier: the object was made here, and holds none yet.
      const lit = d.type === undefined || d.initializer === undefined ? undefined : operand(d.initializer);
      const holds =
        lit !== undefined &&
        ts.isObjectLiteralExpression(lit) &&
        lit.properties.some((m) => {
          const met = ts.isPropertyAssignment(m) ? checker.getContextualType(m.initializer) : undefined;
          return met !== undefined && types.kept(met) !== 0;
        });
      if (holds) add(sym, d.name, types.kept(typeOf(d.name)), "name", false).exported = exported;
      return;
    }
    const loop = ts.isVariableDeclarationList(d.parent) && ts.isForOfStatement(d.parent.parent);
    add(sym, d.name, bits, "name", loop || (d.initializer !== undefined && !emptyMaker(d.initializer))).exported =
      exported;
  };

  /** A class field of direct type: `private`, `#`, or in a class that is not exported. */
  const field = (d: ts.PropertyDeclaration): void => {
    const cls = d.parent;
    const hidden =
      ts.isPrivateIdentifier(d.name) || ts.getModifiers(d)?.some((m) => m.kind === ts.SyntaxKind.PrivateKeyword);
    if (hidden !== true && exportedDecl(cls)) return;
    const bits = types.direct(typeOf(d.name));
    const sym = bits === 0 ? undefined : checker.getSymbolAtLocation(d.name);
    if (sym === undefined) return;
    const place = add(sym, d.name, bits, "field", d.initializer !== undefined && !emptyMaker(d.initializer));
    // A class exported by a specifier is exported all the same: its public fields are read elsewhere.
    place.exported = hidden !== true;
  };

  const walk = (n: ts.Node): void => {
    if (ts.isIdentifier(n) || ts.isPrivateIdentifier(n)) {
      const list = byText.get(n.text);
      if (list === undefined) byText.set(n.text, [n]);
      else list.push(n);
      return;
    }
    if (ts.isVariableDeclaration(n)) variable(n);
    else if (ts.isParameter(n)) parameter(n);
    else if (ts.isPropertyDeclaration(n)) field(n);
    else if (ts.isArrowFunction(n) || ts.isFunctionExpression(n) || ts.isMethodDeclaration(n)) undeclared(n);
    ts.forEachChild(n, walk);
    if (ts.isCallExpression(n) || ts.isNewExpression(n)) calls.push(n);
  };
  walk(sf);
  walked = true;

  let counts: ((node: ts.Node, home?: ts.Node) => boolean) | undefined;
  const live = (node: ts.Node, place: Place): boolean => {
    counts ??= usedFunctions(sf, checker);
    return counts(node, place.form === "field" ? undefined : homeOf(place.id));
  };

  const symbolAt = (id: ts.Node): ts.Symbol | undefined => {
    if (ts.isIdentifier(id) && ts.isExportSpecifier(id.parent))
      return checker.getExportSpecifierLocalTargetSymbol(id.parent);
    return ts.isIdentifier(id) ? referencedSymbol(id, checker) : checker.getSymbolAtLocation(id);
  };
  /** The references of `sym` in the file, the names that declare it aside. */
  const refs = (sym: ts.Symbol): ts.Node[] => {
    const declared = new Set<ts.Node>();
    for (const d of sym.declarations ?? []) {
      const name = ts.getNameOfDeclaration(d);
      if (name !== undefined) declared.add(name);
    }
    return (byText.get(sym.getName()) ?? []).filter((id) => !declared.has(id) && symbolAt(id) === sym);
  };

  /** A name that takes an object made here or an assigned carrier becomes a place (k.stored Places). */
  const made = (sym: ts.Symbol, kind: Kind): Place | undefined => {
    const known = placeOf(sym);
    if (known !== undefined) return known;
    if (places.has(sym)) return undefined;
    const d = sym.valueDeclaration;
    if (d === undefined || d.getSourceFile() !== sf) return undefined;
    if (ts.isBindingElement(d) && ts.isIdentifier(d.name)) {
      // A name a variable's pattern binds: a rest that holds the carrier, an element of a collection.
      let root: ts.Node = d;
      while (ts.isBindingElement(root) || ts.isObjectBindingPattern(root) || ts.isArrayBindingPattern(root))
        root = root.parent;
      return ts.isVariableDeclaration(root) ? add(sym, d.name, kind, "name", false) : undefined;
    }
    if (!ts.isVariableDeclaration(d) || !ts.isIdentifier(d.name)) return undefined;
    if ((ts.getCombinedModifierFlags(d) & ts.ModifierFlags.Ambient) !== 0) return undefined;
    const statement = statementOf(d);
    const place = add(sym, d.name, kind, "name", false);
    place.exported = statement !== undefined && exportedDecl(statement);
    return place;
  };

  /** The place a written target reaches: the name at its root, when that is a place or holds an object literal, or a field named on the way. */
  const targetPlace = (left: ts.Expression, kind: Kind): Place | undefined => {
    let x: ts.Expression = left;
    for (;;) {
      if (ts.isPropertyAccessExpression(x)) {
        const f = placeOf(checker.getSymbolAtLocation(x.name));
        if (f !== undefined && f.form === "field") return f;
        x = x.expression;
      } else if (ts.isElementAccessExpression(x) || ts.isNonNullExpression(x) || ts.isParenthesizedExpression(x))
        x = x.expression;
      else break;
    }
    if (!ts.isIdentifier(x)) return undefined;
    const sym = checker.getSymbolAtLocation(x);
    if (sym === undefined) return undefined;
    const known = placeOf(sym);
    if (known !== undefined || x === left) return known;
    const d = sym.valueDeclaration;
    const init = d !== undefined && ts.isVariableDeclaration(d) ? d.initializer : undefined;
    if (init === undefined) return undefined;
    const lit = operand(init);
    return ts.isObjectLiteralExpression(lit) || ts.isArrayLiteralExpression(lit) ? made(sym, kind) : undefined;
  };

  /** `.catch(g)` or `.then(f, g)` with `g` a function: the rejection is taken there, and E1452 judges the catch. */
  const handled = (call: ts.CallExpression, name: string): boolean => {
    const g = name === "then" ? call.arguments[1] : name === "catch" ? call.arguments[0] : undefined;
    if (g === undefined) return false;
    const t = typeOf(g);
    return (t.flags & (ts.TypeFlags.Undefined | ts.TypeFlags.Null | ts.TypeFlags.Void)) === 0
      ? t.getCallSignatures().length > 0
      : false;
  };

  /** Whether an `error` a destructuring binds is read (k.failures Reading). */
  const errorRead = (pattern: ts.BindingName): boolean => {
    if (!ts.isObjectBindingPattern(pattern)) return false;
    return pattern.elements.some((el) => {
      if (el.dotDotDotToken === undefined && (el.propertyName ?? el.name).getText(sf) !== "error") return false;
      if (!ts.isIdentifier(el.name)) return false;
      const sym = checker.getSymbolAtLocation(el.name);
      return sym !== undefined && refs(sym).some((r) => readsAt(r, sf, checker));
    });
  };

  /**
   * Where the value `start` ends up (k.stored Reads): followed through the member reads, element reads and method
   * calls that still keep the carrier, the literals it is put in and the calls whose result carries it on, to the first
   * position that reads it, moves it, loses it or reads nothing.
   */
  const climb = (start: ts.Node, o: Origin): Outcome => {
    const mark = o.place === undefined ? continued : uses;
    let top = start;
    let n = start;
    let path = o.place?.path ?? [];
    let object = o.carried;
    mark.add(start);
    const none = (tested = false, quiet = false): Outcome => ({ t: "none", at: top, tested, quiet });
    const lost = (how: How): Outcome => ({ t: "lost", at: top, how });
    const keeps = (t: ts.Type): boolean => (types.kept(t) & o.kind) !== 0;
    // A promise in a statement's value is the statement rule's (k.floating 1); a `Result` there is reported here.
    const quietLeaf = (leaf: ts.Node): boolean => o.kind === PROMISE && statementLeaf(leaf);
    const step = (next: ts.Node): void => {
      top = next;
      n = next;
      mark.add(next);
    };
    const moveTo = (q: Place): Outcome => {
      // A place whose type keeps the promise and not its `Result` loses the `Result` (k.stored Keeps).
      if (o.kind === RESULT && q.kind === PROMISE) return o.place === undefined ? lost("stored") : none();
      if (o.place !== undefined || !o.empty) q.stored = true;
      return { t: "move", to: [q] };
    };
    /** Whether an array pattern leaves a member of the tuple it takes that keeps the carrier with no name. */
    const unbound = (pattern: ts.ArrayBindingPattern): boolean => {
      const t = typeOf(pattern);
      if (!checker.isTupleType(t)) return false;
      const members = typeArgumentsOf(t, checker);
      const rest = pattern.elements.findIndex((el) => ts.isBindingElement(el) && el.dotDotDotToken !== undefined);
      return members.some((m, i) => {
        if (!keeps(m) || (rest >= 0 && i >= rest)) return false;
        const el = pattern.elements[i];
        return el === undefined || ts.isOmittedExpression(el);
      });
    };
    const restName = (id: ts.Identifier): boolean =>
      ts.isBindingElement(id.parent) && id.parent.dotDotDotToken !== undefined && id.parent.name === id;
    /** The names a pattern or a `for…of` binds: a move to each that is a place (Reads 6). */
    const bound = (pattern: ts.BindingName): Outcome => {
      if (path.length > 0) {
        if (!ts.isObjectBindingPattern(pattern)) return SKIP;
        let at: ts.ObjectBindingPattern = pattern;
        for (let i = 0; i < path.length; i++) {
          const el = at.elements.find(
            (x) => x.dotDotDotToken === undefined && (x.propertyName ?? x.name).getText(sf) === path[i],
          );
          const rest = el === undefined ? at.elements.find((x) => x.dotDotDotToken !== undefined) : undefined;
          if (rest !== undefined) {
            // The rest holds the property: its name is a place.
            const sym = checker.getSymbolAtLocation(rest.name);
            const q = sym === undefined ? undefined : made(sym, o.kind);
            return q === undefined ? READ : moveTo(q);
          }
          if (el === undefined) return SKIP;
          if (ts.isObjectBindingPattern(el.name)) at = el.name;
          else if (i === path.length - 1 && ts.isIdentifier(el.name)) {
            const q = placeOf(checker.getSymbolAtLocation(el.name));
            return q === undefined ? none() : moveTo(q);
          } else return READ;
        }
        return none();
      }
      if (ts.isArrayBindingPattern(pattern) && unbound(pattern)) return none();
      const ids: ts.Identifier[] = [];
      names(pattern, ids);
      const to: Place[] = [];
      for (const id of ids) {
        const sym = checker.getSymbolAtLocation(id);
        // A name that takes an object holding a `Result` in a property, or the rest of one, holds it.
        const holds = (types.holder(typeOf(id)) & o.kind) !== 0 || (restName(id) && keeps(typeOf(id)));
        const q = placeOf(sym) ?? (holds && sym !== undefined ? made(sym, o.kind) : undefined);
        if (q !== undefined && (o.kind === PROMISE || q.kind === RESULT)) {
          q.stored = true;
          to.push(q);
        }
      }
      if (to.length > 0) return { t: "move", to };
      if (o.kind === RESULT && errorRead(pattern)) return READ;
      // A `Result` destructured without its `error` is E1453's at the pattern (k.failures Taking a failure).
      return none(false, o.place === undefined && o.kind === RESULT && ts.isObjectBindingPattern(pattern));
    };
    for (;;) {
      const p = n.parent;
      if (
        ts.isParenthesizedExpression(p) ||
        ts.isAsExpression(p) ||
        ts.isSatisfiesExpression(p) ||
        ts.isTypeAssertionExpression(p) ||
        ts.isNonNullExpression(p)
      ) {
        n = p;
        mark.add(p);
        continue;
      }
      if (ts.isConditionalExpression(p)) {
        if (p.condition === n) return none(true);
        n = p;
        continue;
      }
      if (ts.isBinaryExpression(p)) {
        const op = p.operatorToken.kind;
        if (op === ts.SyntaxKind.BarBarToken || op === ts.SyntaxKind.QuestionQuestionToken) {
          n = p;
          continue;
        }
        if (op === ts.SyntaxKind.AmpersandAmpersandToken || op === ts.SyntaxKind.CommaToken) {
          if (p.right !== n) return none(op === ts.SyntaxKind.AmpersandAmpersandToken, quietLeaf(p));
          n = p;
          continue;
        }
        if (ASSIGNS.has(op) && p.right === n) {
          if (path.length > 0) return READ;
          // A property or element whose written type keeps none loses it, whatever holds the property.
          if (!ts.isIdentifier(p.left) && !keeps(typeOf(p.left))) return lost("stored");
          const q = ts.isIdentifier(p.left)
            ? (placeOf(checker.getSymbolAtLocation(p.left)) ?? assignedName(p.left, o.kind))
            : targetPlace(p.left, o.kind);
          if (q !== undefined) return moveTo(q);
          return keeps(typeOf(p.left)) ? READ : lost("stored");
        }
        return none(isTested(n));
      }
      if (ts.isAwaitExpression(p)) {
        if (o.kind === PROMISE || !keeps(typeOf(p))) return READ;
        step(p);
        continue;
      }
      if (ts.isPropertyAccessExpression(p) && p.expression === n) {
        if (path.length > 0) {
          if (p.name.text !== path[0]) return SKIP;
          path = path.slice(1);
          step(p);
          continue;
        }
        const call = p.parent;
        const name = p.name.text;
        if (ts.isCallExpression(call) && call.expression === p) {
          // Reads 7: a parameter of a function literal given to the method takes the elements.
          for (const a of call.arguments) {
            const fn = fnLiteral(a) ?? namedFunction(a);
            if (fn === undefined) continue;
            for (const q of callbackPlaces(fn, o.kind)) {
              if (o.place === undefined) fed.push(q);
              else if (o.live && !o.place.feeds.includes(q)) o.place.feeds.push(q);
            }
          }
          if (o.place !== undefined && call.arguments.some((a) => types.kept(typeOf(a)) !== 0)) o.place.stored = true;
          if (o.kind === PROMISE && handled(call, name)) return READ;
          if (!keeps(typeOf(call))) return none();
          step(call);
          continue;
        }
        if (o.kind === RESULT && name === "error" && types.carrier(typeOf(n)) && !isThenableType(typeOf(n), checker))
          return readsAt(p, sf, checker) ? READ : none();
        if (keeps(typeOf(p))) {
          step(p);
          continue;
        }
        // `(await load()).ok` on a value no name holds is E1453's at the expression (k.failures Taking a failure).
        const unread = o.place === undefined && o.kind === RESULT && (name === "ok" || name === "value");
        return none(false, unread && !ts.isIdentifier(top) && !ts.isPropertyAccessExpression(top));
      }
      if (ts.isElementAccessExpression(p) && p.expression === n) {
        if (path.length > 0 || !keeps(typeOf(p))) return none();
        step(p);
        continue;
      }
      const spread = ts.isSpreadElement(p) ? p : undefined;
      const arg = spread ?? n;
      const host = arg.parent;
      if ((ts.isCallExpression(host) || ts.isNewExpression(host)) && host.expression !== arg && ts.isExpression(arg)) {
        if (ts.isCallExpression(host) && host.expression.kind === ts.SyntaxKind.ImportKeyword) return none();
        // A store's initial state is store state (k.given Not held).
        if (ts.isCallExpression(host) && host.arguments[1] === arg && storeCall(host)) return READ;
        const given = meets(host, arg, o.kind, path.length > 0);
        if (given === "lost") return lost("given");
        if (given === "kept") {
          // The callee holds it. A result that keeps a carrier too is an object made here, judged where it stands.
          if (path.length === 0 && types.direct(typeOf(host)) === 0 && keeps(typeOf(host)) && !extends_(host)) {
            carried.set(host, o.kind);
            if (walked && !late.includes(host)) late.push(host);
          }
          return READ;
        }
        if (path.length > 0) return READ;
        if (!keeps(typeOf(host))) return lost("given");
        // A place given beside a carrier to a call that carries both on (`Object.assign(o, { a: save() })`) is stored into.
        if (o.place !== undefined && (host.arguments ?? []).some((a) => a !== arg && types.kept(typeOf(a)) !== 0))
          o.place.stored = true;
        object = true;
        step(host);
        continue;
      }
      if (
        spread !== undefined ||
        ts.isArrayLiteralExpression(p) ||
        ts.isSpreadAssignment(p) ||
        ((ts.isPropertyAssignment(p) || ts.isShorthandPropertyAssignment(p)) && ts.isObjectLiteralExpression(p.parent))
      ) {
        const lit = ts.isArrayLiteralExpression(p) ? p : p.parent;
        if (!ts.isArrayLiteralExpression(lit) && !ts.isObjectLiteralExpression(lit)) return none();
        object = true;
        step(lit);
        continue;
      }
      if (ts.isReturnStatement(p) || ts.isYieldExpression(p) || (ts.isArrowFunction(p) && p.body === n)) {
        const fn = ts.isArrowFunction(p) ? p : homeOf(p);
        // An element a callback returns counts only through the call's own result (Reads 7).
        if (o.place?.form === "callback" && fn === homeOf(o.place.id)) return none();
        const written = fn !== undefined && ts.isFunctionLike(fn) ? fn.type : undefined;
        if (written === undefined || keeps(checker.getTypeFromTypeNode(written))) return RETURNED;
        return lost("returned");
      }
      if (ts.isVariableDeclaration(p) && p.initializer === n) {
        if (!ts.isIdentifier(p.name)) return bound(p.name);
        if (path.length > 0) return READ;
        const sym = checker.getSymbolAtLocation(p.name);
        const q = placeOf(sym);
        if (q !== undefined) return moveTo(q);
        if (p.type !== undefined && !keeps(typeOf(p.name))) return lost("stored");
        // An object made here, or a part of one, bound to a name: the name holds the carrier.
        const name = sym === undefined || !(object || o.place !== undefined) ? undefined : made(sym, o.kind);
        return name === undefined ? READ : moveTo(name);
      }
      if (ts.isForOfStatement(p) && p.expression === n) {
        if (p.awaitModifier !== undefined && o.kind === PROMISE) return READ;
        const d = ts.isVariableDeclarationList(p.initializer) ? p.initializer.declarations[0] : undefined;
        return d === undefined ? none() : bound(d.name);
      }
      if (ts.isJsxExpression(p) || ts.isJsxSpreadAttribute(p)) {
        if (!ts.isExpression(n)) return none();
        const met = checker.getContextualType(n);
        if (met === undefined) return none();
        return keeps(met) ? READ : lost("given");
      }
      if (ts.isPropertyDeclaration(p) && p.initializer === n) {
        const q = placeOf(checker.getSymbolAtLocation(p.name));
        if (q !== undefined) return moveTo(q);
        return keeps(typeOf(p.name)) ? READ : lost("stored");
      }
      if (ts.isParameter(p) && p.initializer === n) {
        // A default value is a stored value: the parameter is its place, and a written type that keeps none loses it.
        const q = ts.isIdentifier(p.name) ? placeOf(checker.getSymbolAtLocation(p.name)) : undefined;
        if (q !== undefined) return moveTo(q);
        return p.type === undefined || keeps(typeOf(p.name)) ? READ : lost("stored");
      }
      if (ts.isBindingElement(p) && p.initializer === n) {
        const q = ts.isIdentifier(p.name) ? placeOf(checker.getSymbolAtLocation(p.name)) : undefined;
        return q === undefined ? READ : moveTo(q);
      }
      if (ts.isParameter(p) || ts.isBindingElement(p)) return READ;
      if (ts.isExportAssignment(p)) return { t: "exported", at: top };
      if (ts.isExpressionStatement(p) || ts.isVoidExpression(p)) {
        // A statement's whole value is reported where the statement's own rule reports it: at its first character.
        let whole: ts.Node = n;
        while (ts.isParenthesizedExpression(whole.parent) || ts.isVoidExpression(whole.parent)) whole = whole.parent;
        if (ts.isExpressionStatement(whole.parent)) top = whole;
        return none(false, quietLeaf(n));
      }
      return none(isTested(n));
    }
  };

  /** A name with no written type that is assigned a carrier is a place (k.stored Places); a written type that keeps none loses it. */
  const assignedName = (left: ts.Identifier, kind: Kind): Place | undefined => {
    const sym = checker.getSymbolAtLocation(left);
    const d = sym?.valueDeclaration;
    if (sym === undefined || d === undefined || !ts.isVariableDeclaration(d) || d.type !== undefined) return undefined;
    return made(sym, kind);
  };

  /** A method call on a value whose type keeps a carrier is a use of that value, no value of its own. */
  const extends_ = (call: ts.CallExpression | ts.NewExpression): boolean => {
    const callee = call.expression;
    if (!ts.isPropertyAccessExpression(callee) && !ts.isElementAccessExpression(callee)) return false;
    return types.kept(typeOf(callee.expression)) !== 0;
  };

  /**
   * How the type an argument meets takes it (k.given Meeting a type): `kept` where the parameter's type keeps it,
   * `carried` where it does so only through a type parameter of the function called, `lost` where it keeps none.
   */
  const meets = (
    call: ts.CallExpression | ts.NewExpression,
    arg: ts.Expression,
    kind: Kind,
    whole: boolean,
  ): "kept" | "carried" | "lost" => {
    const inner = ts.isSpreadElement(arg) ? arg.expression : arg;
    const met = checker.getContextualType(inner);
    const here = met !== undefined && (types.kept(met) & kind) !== 0;
    if (whole) return here ? "kept" : "lost";
    const decl = checker.getResolvedSignature(call)?.getDeclaration();
    const index = call.arguments?.indexOf(arg) ?? -1;
    const param =
      decl === undefined || index < 0 ? undefined : decl.parameters[Math.min(index, decl.parameters.length - 1)];
    // The written type keeps it whatever its type parameters become: `Iterable<T | PromiseLike<T>>` given promises of `unknown`.
    if (param?.type !== undefined && (types.kept(checker.getTypeFromTypeNode(param.type)) & kind) !== 0) return "kept";
    if (!here) return "lost";
    if (decl === undefined || param?.type === undefined) return "kept";
    const own = new Set<string>();
    for (const tp of decl.typeParameters ?? []) own.add(tp.name.text);
    if (ts.isConstructorDeclaration(decl)) for (const tp of decl.parent.typeParameters ?? []) own.add(tp.name.text);
    let generic = false;
    const scan = (t: ts.Node): void => {
      if (ts.isTypeReferenceNode(t) && ts.isIdentifier(t.typeName) && own.has(t.typeName.text)) generic = true;
      else ts.forEachChild(t, scan);
    };
    scan(param.type);
    return generic ? "carried" : "kept";
  };

  /** The function a name is bound to in this file: a declaration with a body, or a literal that initializes a name. */
  const namedFunction = (e: ts.Expression): Literal | ts.FunctionDeclaration | undefined => {
    const x = operand(e);
    const d = ts.isIdentifier(x) ? checker.getSymbolAtLocation(x)?.valueDeclaration : undefined;
    if (d === undefined || d.getSourceFile() !== sf) return undefined;
    if (ts.isFunctionDeclaration(d)) return d.body === undefined ? undefined : d;
    return ts.isVariableDeclaration(d) && d.initializer !== undefined ? fnLiteral(operand(d.initializer)) : undefined;
  };
  /** Whether `call` is `@keel/store`'s `store`, through aliases. */
  const storeCall = (call: ts.CallExpression): boolean => {
    const sym = checker.getSymbolAtLocation(call.expression);
    const target = sym !== undefined && (sym.flags & ts.SymbolFlags.Alias) !== 0 ? checker.getAliasedSymbol(sym) : sym;
    const file = target?.declarations?.[0]?.getSourceFile().fileName;
    return target?.getName() === "store" && file !== undefined && STORE.test(file);
  };

  const callbacks = new Map<ts.Node, Place[]>();
  /** The parameters of a function literal that take a carrier of `kind`: a place each, read in the literal's own body. */
  const callbackPlaces = (fn: Literal | ts.FunctionDeclaration, kind: Kind): readonly Place[] => {
    let list = callbacks.get(fn);
    if (list === undefined) {
      list = [];
      callbacks.set(fn, list);
      for (const p of fn.parameters) {
        if (!ts.isIdentifier(p.name)) continue;
        const sym = checker.getSymbolAtLocation(p.name);
        if (sym === undefined) continue;
        const known = placeOf(sym);
        if (known !== undefined) list.push(known);
        else if (!places.has(sym)) {
          const bits = types.direct(typeOf(p.name)) || types.holder(typeOf(p.name));
          if (bits !== 0) list.push(add(sym, p.name, bits, "callback", true));
        }
      }
    }
    return list.filter((q) => q.kind === kind);
  };

  /**
   * A call that is a statement's value, bare or awaited, whose result is an object with a `Result` in a property:
   * discarded as a statement of a `Result` is.
   */
  const dropped = (c: ts.CallExpression | ts.NewExpression): void => {
    let n: ts.Node = c;
    while (ts.isParenthesizedExpression(n.parent) || ts.isAwaitExpression(n.parent) || ts.isVoidExpression(n.parent))
      n = n.parent;
    if (!ts.isExpressionStatement(n.parent)) return;
    const t = typeOf(c);
    if (types.holder(checker.getAwaitedType(t) ?? t) === 0) return;
    const decl = checker.getResolvedSignature(c)?.getDeclaration();
    if (decl?.type?.kind === ts.SyntaxKind.ThisType) return;
    found.push({
      code: "E1453",
      at: n.getStart(sf),
      message: RESULT_DISCARDED,
      fix: null,
      see: "k.failures",
      soft: true,
    });
  };

  /** Each call or `new` whose value is made here: a direct type no receiver gave it, or an argument carried on. */
  const value = (c: ts.Node): void => {
    if (!ts.isCallExpression(c) && !ts.isNewExpression(c)) return;
    if (continued.has(c)) return;
    const was = carried.get(c);
    const bits = was ?? types.direct(typeOf(c));
    if (bits === 0 && !extends_(c)) dropped(c);
    if (extends_(c)) return;
    // An object with a `Result` in a direct property is judged where its type is lost (k.given Lost); a statement of
    // one is `dropped`'s.
    const held = bits === 0 && (types.holder(typeOf(c)) & RESULT) !== 0;
    if (bits === 0 && !held) return;
    const kind = was ?? (held ? RESULT : kindOf(bits));
    fed = [];
    const o = climb(c, { kind, place: undefined, empty: emptyMaker(c), live: true, carried: was !== undefined });
    const feeds = fed;
    const result = kind === RESULT;
    const code = result ? "E1453" : "E1456";
    const see = result ? "k.failures" : "k.floating";
    if (held) {
      if (o.t === "lost")
        pending.push({
          origin: c,
          fed: [],
          diag: { code, at: o.at.getStart(sf), message: LOST[o.how][1], fix: null, see: "k.given" },
        });
      return;
    }
    if (o.t === "lost")
      pending.push({
        origin: c,
        fed: [],
        diag: { code, at: o.at.getStart(sf), message: LOST[o.how][result ? 1 : 0], fix: null, see: "k.given" },
      });
    else if (o.t === "exported")
      pending.push({
        origin: c,
        fed: [],
        diag: { code, at: o.at.getStart(sf), message: result ? RESULT_EXPORTED : EXPORTED, fix: null, see: "k.stored" },
      });
    else if (o.t === "none" && !o.quiet)
      pending.push({
        origin: c,
        fed: feeds,
        diag: {
          code,
          at: o.at.getStart(sf),
          message: result ? RESULT_DISCARDED : STATEMENT,
          fix: null,
          see,
          soft: true,
        },
      });
  };

  /** Whether `start`, a use of a place, is written to: the target of an assignment, or the root of one. */
  const written = (start: ts.Node): ts.BinaryExpression | undefined => {
    let n = start;
    for (;;) {
      const p = n.parent;
      if (
        ts.isParenthesizedExpression(p) ||
        ts.isNonNullExpression(p) ||
        ((ts.isPropertyAccessExpression(p) || ts.isElementAccessExpression(p)) && p.expression === n)
      )
        n = p;
      else break;
    }
    const p = n.parent;
    return ts.isBinaryExpression(p) &&
      p.left === n &&
      (ASSIGNS.has(p.operatorToken.kind) || COMPOUND.has(p.operatorToken.kind))
      ? p
      : undefined;
  };

  const use = (place: Place, ref: ts.Node): void => {
    if (ts.isExportSpecifier(ref.parent)) {
      place.exported = true;
      return;
    }
    if (ts.isPartOfTypeNode(ref) || ts.isTypeQueryNode(ref.parent)) return;
    let start = ref;
    if (place.form === "field") {
      if (!ts.isPropertyAccessExpression(ref.parent) || ref.parent.name !== ref) return;
      start = ref.parent;
    } else if (ts.isPropertyAccessExpression(ref.parent) && ref.parent.name === ref) return;
    const write = written(start);
    const alive = live(start, place);
    const apply = (o: Outcome): void => {
      if (o.t === "read") {
        place.read = true;
        if (o.returned !== true) place.taken = true;
      } else if (o.t === "move") for (const q of o.to) if (!place.moves.includes(q)) place.moves.push(q);
    };
    if (write !== undefined) {
      if (!emptyMaker(write.right) && types.kept(typeOf(write.right)) !== 0) place.stored = true;
      uses.add(start);
      // An assignment to the place is its value where it stands: `return (cached ??= load())` returns the place.
      if (write.left === start && alive && ASSIGNS.has(write.operatorToken.kind)) {
        const o = climb(write, { kind: place.kind, place, empty: false, live: alive, carried: false });
        if (o.t === "read" || o.t === "move") apply(o);
      }
      return;
    }
    const o = climb(start, { kind: place.kind, place, empty: false, live: alive, carried: false });
    if (o.t === "skip") return;
    place.uses++;
    if (o.t === "none" && o.tested) place.tests++;
    if (alive) apply(o);
  };

  /** A field read by a destructuring (`const { items } = this`): a move to the name it binds (Reads 6). */
  const destructured = (place: Place, id: ts.Node): void => {
    const el = id.parent;
    if (!ts.isBindingElement(el) || el.dotDotDotToken !== undefined || (el.propertyName ?? el.name) !== id) return;
    const pattern = el.parent;
    if (!ts.isObjectBindingPattern(pattern)) return;
    const prop = checker.getPropertyOfType(typeOf(pattern), place.sym.getName());
    const own = place.sym.declarations ?? [];
    if (prop === undefined || !(prop.declarations ?? []).some((d) => own.includes(d))) return;
    place.uses++;
    if (!live(el, place)) return;
    const q = ts.isIdentifier(el.name) ? placeOf(checker.getSymbolAtLocation(el.name)) : undefined;
    if (q === undefined) place.read = true;
    else {
      q.stored = true;
      if (!place.moves.includes(q)) place.moves.push(q);
    }
  };

  for (const c of calls) value(c);
  for (let i = 0, j = 0; i < queue.length || j < late.length; ) {
    const place = queue[i];
    if (place !== undefined) {
      i++;
      for (const ref of refs(place.sym)) use(place, ref);
      if (place.form === "field") for (const id of byText.get(place.sym.getName()) ?? []) destructured(place, id);
      continue;
    }
    const c = late[j++];
    if (c !== undefined) value(c);
  }

  // The least set: a place is read when a use reads it, or moves it to a place that is read.
  const all = [...places.values()].flat();
  for (let grew = true; grew; ) {
    grew = false;
    for (const p of all) {
      // A function given by name feeds through its parameter's reads other than a return, as a literal's do (Reads 7).
      const took = p.moves.some((q) => q.taken) || p.feeds.some((q) => (q.form === "callback" ? q.read : q.taken));
      if ((!p.read || !p.taken) && took) {
        p.read = true;
        p.taken = true;
        grew = true;
      } else if (!p.read && p.moves.some((q) => q.read)) {
        p.read = true;
        grew = true;
      }
    }
  }
  /** Whether a move leads from `p` back to it. */
  const cycles = (p: Place): boolean => {
    const seen = new Set<Place>();
    const stack = [...p.moves];
    for (let q = stack.pop(); q !== undefined; q = stack.pop()) {
      if (q === p) return true;
      if (seen.has(q)) continue;
      seen.add(q);
      stack.push(...q.moves);
    }
    return false;
  };
  for (const p of all) {
    if (p.read || !p.stored || p.form === "callback") continue;
    // The diagnostic is where the moves end, at each place of a cycle among them.
    if (p.moves.length > 0 && !cycles(p)) continue;
    const result = p.kind === RESULT;
    const message =
      p.form === "param"
        ? result
          ? RESULT_PARAMETER
          : PARAMETER
        : p.exported && p.form === "name"
          ? result
            ? RESULT_EXPORTED
            : EXPORTED
          : p.uses === 0
            ? result
              ? RESULT_DISCARDED
              : STATEMENT
            : result
              ? FAILURE_NOT_READ
              : p.tests === p.uses
                ? TESTED
                : STORED;
    found.push({
      code: result ? "E1453" : "E1456",
      at: p.id.getStart(sf),
      message,
      fix: null,
      see: p.form === "param" ? "k.given" : "k.stored",
    });
  }
  // A made value a place's use reaches is that use's, judged with the place.
  for (const { origin, diag, fed: took } of pending)
    if (!uses.has(origin) && !took.some((q) => q.read)) found.push(diag);
  return { found, uses };
}
