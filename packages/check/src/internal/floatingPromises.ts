import ts from "typescript";
import type { Edit } from "../types/Edit.ts";
import type { Floating } from "./Floating.ts";
import { RESULT_DISCARDED } from "./RESULT_DISCARDED.ts";
import { readsParam } from "./readsParam.ts";
import { referencedSymbol } from "./referencedSymbol.ts";

const STATEMENT = "promise not awaited, returned or passed on";
const DROPPED = "async function given where its promise is dropped";
const RACE = "the losers of a race are dropped";
const TESTED = "promise tested, not awaited: const p = f(); if (p) await p";
const COMPARISONS = new Set([
  ts.SyntaxKind.EqualsEqualsEqualsToken,
  ts.SyntaxKind.ExclamationEqualsEqualsToken,
  ts.SyntaxKind.EqualsEqualsToken,
  ts.SyntaxKind.ExclamationEqualsToken,
  ts.SyntaxKind.LessThanToken,
  ts.SyntaxKind.LessThanEqualsToken,
  ts.SyntaxKind.GreaterThanToken,
  ts.SyntaxKind.GreaterThanEqualsToken,
]);
const ON_ERROR = "onError does not read the error";
const OBSERVER = "error observer does not read the event";
const RESULT_DROPPED = "Result returned where it is dropped";
/** The storing calls whose argument a promise is kept in: method name -> index of the first stored argument. */
const STORES: ReadonlyMap<string, number> = new Map([
  ["push", 0],
  ["unshift", 0],
  ["splice", 2],
  ["set", 1],
  ["add", 0],
]);

const OPAQUE = ts.TypeFlags.Any | ts.TypeFlags.Unknown;
const NOTHING = ts.TypeFlags.Undefined | ts.TypeFlags.Null | ts.TypeFlags.Void;

/** A type with a callable `then` member, or a union holding one; `any` and `unknown` are not (k.errors Floating promises). */
function isThenable(t: ts.Type, checker: ts.TypeChecker): boolean {
  if ((t.flags & OPAQUE) !== 0) return false;
  if (t.isUnion()) return t.types.some((m) => isThenable(m, checker));
  const then = checker.getPropertyOfType(t, "then");
  if (then === undefined) return false;
  return checker.getTypeOfSymbol(then).getCallSignatures().length > 0;
}

/** An array or tuple whose element type holds a promise (a promise array). */
function isPromiseArray(t: ts.Type, checker: ts.TypeChecker): boolean {
  if (t.isUnion()) return t.types.some((m) => isPromiseArray(m, checker));
  if (!checker.isArrayType(t) && !checker.isTupleType(t)) return false;
  const element = checker.getIndexTypeOfType(t, ts.IndexKind.Number);
  return element !== undefined && isThenable(element, checker);
}

/** A type a rejection handler may have: a function type (not `undefined`, `null` or `void`). */
const isFunctionType = (t: ts.Type): boolean =>
  (t.flags & NOTHING) === 0 && (t.isUnion() ? t.types.every(isFunctionType) : t.getCallSignatures().length > 0);

/**
 * A call that catches the rejection of the promise it is called on: `.catch(g)` or `.then(f, g)` with `g` of a function
 * type. Whether that catch is allowed is E1452's to judge.
 */
function handledChain(e: ts.Expression, checker: ts.TypeChecker): boolean {
  if (!ts.isCallExpression(e) || !ts.isPropertyAccessExpression(e.expression)) return false;
  const name = e.expression.name.text;
  const g = name === "then" ? e.arguments[1] : name === "catch" ? e.arguments[0] : undefined;
  return g !== undefined && isFunctionType(checker.getTypeAtLocation(g));
}

const ASSIGNMENT = new Set([
  ts.SyntaxKind.EqualsToken,
  ts.SyntaxKind.PlusEqualsToken,
  ts.SyntaxKind.MinusEqualsToken,
  ts.SyntaxKind.AsteriskEqualsToken,
  ts.SyntaxKind.SlashEqualsToken,
  ts.SyntaxKind.BarBarEqualsToken,
  ts.SyntaxKind.AmpersandAmpersandEqualsToken,
  ts.SyntaxKind.QuestionQuestionEqualsToken,
]);
const BRANCHES = new Set([
  ts.SyntaxKind.CommaToken,
  ts.SyntaxKind.AmpersandAmpersandToken,
  ts.SyntaxKind.BarBarToken,
  ts.SyntaxKind.QuestionQuestionToken,
]);

/** A leaf of a statement's value, and whether an `await` before the whole statement would reach it. */
type Leaf = { readonly e: ts.Expression; readonly reached: boolean };

/**
 * The expressions a statement's value is made of: through parentheses, `void`, comma operands and logical and `?:`
 * branches. `reached` follows what an `await` of the whole would await: a `?:` branch, `&&`'s right operand, both of
 * `||` and `??`, a comma's last operand; never through a nested `void` or a comma's other operands.
 */
function leaves(e: ts.Expression, out: Leaf[], reached: boolean, top: boolean): void {
  if (ts.isParenthesizedExpression(e)) leaves(e.expression, out, reached, top);
  else if (ts.isVoidExpression(e)) leaves(e.expression, out, reached && top, false);
  else if (ts.isBinaryExpression(e) && BRANCHES.has(e.operatorToken.kind)) {
    const op = e.operatorToken.kind;
    const leftReached = op === ts.SyntaxKind.BarBarToken || op === ts.SyntaxKind.QuestionQuestionToken;
    leaves(e.left, out, reached && leftReached, false);
    leaves(e.right, out, reached, false);
  } else if (ts.isConditionalExpression(e)) {
    leaves(e.whenTrue, out, reached, false);
    leaves(e.whenFalse, out, reached, false);
  } else if (ts.isObjectLiteralExpression(e)) {
    for (const p of e.properties) if (ts.isPropertyAssignment(p)) leaves(p.initializer, out, false, false);
  } else out.push({ e, reached });
}

/** A leaf that floats: a promise or promise array not stored, not awaited and not chained by a catch. */
function floats(e: ts.Expression, checker: ts.TypeChecker): boolean {
  if (ts.isAwaitExpression(e) || handledChain(e, checker)) return false;
  if (ts.isBinaryExpression(e) && ASSIGNMENT.has(e.operatorToken.kind)) return false;
  // `.then(f)`, `.then(f, undefined)`, `.then(f, null)` and `.finally(f)` pass the rejection on: judged as their receiver.
  if (ts.isCallExpression(e) && ts.isPropertyAccessExpression(e.expression)) {
    const name = e.expression.name.text;
    if (name === "then" || name === "finally" || name === "catch") {
      const receiver = e.expression.expression;
      if (isThenable(checker.getTypeAtLocation(receiver), checker)) return floats(receiver, checker);
    }
  }
  const t = checker.getTypeAtLocation(e);
  return (
    isThenable(t, checker) ||
    isPromiseArray(t, checker) ||
    (ts.isCallExpression(e) && !assigns(e) && !returnsThis(e, checker) && holds(t, checker))
  );
}

/** The `async` function whose body block holds `n` directly, if any. */
function inAsyncBody(n: ts.Statement): boolean {
  const block = n.parent;
  if (block === undefined || !ts.isBlock(block)) return false;
  const fn = block.parent;
  if (fn === undefined || !ts.isFunctionLike(fn)) return false;
  return (ts.getCombinedModifierFlags(fn) & ts.ModifierFlags.Async) !== 0;
}

/** Binds looser than `await`: needs parentheses once `await ` stands before it. */
function loose(e: ts.Expression): boolean {
  return (
    ts.isBinaryExpression(e) ||
    ts.isConditionalExpression(e) ||
    ts.isArrowFunction(e) ||
    ts.isYieldExpression(e) ||
    ts.isAsExpression(e) ||
    ts.isSatisfiesExpression(e)
  );
}

/**
 * The fix: `await ` before the statement's expression, in place of a leading `void `, parenthesised when it binds
 * looser; `await Promise.all(…)` around a promise array.
 */
function awaitEdits(e: ts.Expression, sf: ts.SourceFile, checker: ts.TypeChecker): readonly Edit[] {
  const start = e.getStart(sf);
  const inner = ts.isVoidExpression(e) ? e.expression : e;
  const t = checker.getTypeAtLocation(inner);
  if (!isThenable(t, checker) && isPromiseArray(t, checker)) {
    const from = inner.getStart(sf);
    return [
      { start, end: from, text: "await Promise.all(" },
      { start: inner.end, end: inner.end, text: ")" },
    ];
  }
  if (ts.isVoidExpression(e)) return [{ start, end: e.expression.getStart(sf), text: "await " }];
  if (loose(e))
    return [
      { start, end: start, text: "await (" },
      { start: e.end, end: e.end, text: ")" },
    ];
  return [{ start, end: start, text: "await " }];
}

/**
 * Whether a return type holds a promise, or is one nothing can judge (`any`; a type parameter and `unknown` but in a
 * type `owned` says is declared in a file E1456 reads).
 */
function keepsPromise(t: ts.Type, checker: ts.TypeChecker, unknownDrops: boolean): boolean {
  if ((t.flags & (ts.TypeFlags.Unknown | ts.TypeFlags.TypeParameter)) !== 0) return !unknownDrops;
  if ((t.flags & ts.TypeFlags.Any) !== 0) return true;
  if (t.isUnion()) return t.types.some((m) => keepsPromise(m, checker, unknownDrops));
  return isThenable(t, checker);
}

/** Whether a function-typed expression returns a promise (an `async` function; an `async function*` returns none). */
function returnsPromise(e: ts.Node, checker: ts.TypeChecker): boolean {
  if (
    (ts.isArrowFunction(e) || ts.isFunctionExpression(e) || ts.isMethodDeclaration(e)) &&
    e.modifiers?.some((m) => m.kind === ts.SyntaxKind.AsyncKeyword)
  )
    return ts.isArrowFunction(e) || e.asteriskToken === undefined;
  const sigs = checker.getTypeAtLocation(e).getCallSignatures();
  return sigs.length > 0 && sigs.every((s) => isThenable(checker.getReturnTypeOfSignature(s), checker));
}

/**
 * Whether `met`, the type a callback meets, is a function type, or a union whose members with a call signature are
 * function types (`EventListenerOrEventListenerObject`), every signature of which drops its return value's promise.
 */
function dropsType(met: ts.Type, checker: ts.TypeChecker, owned: (fileName: string) => boolean): boolean {
  const target = checker.getNonNullableType(met);
  if ((target.flags & (OPAQUE | ts.TypeFlags.TypeParameter)) !== 0) return false;
  const members = (target.isUnion() ? target.types : [target]).filter((m) => m.getCallSignatures().length > 0);
  const sigs = members.flatMap((m) => m.getCallSignatures());
  if (sigs.length === 0) return false;
  return sigs.every((s) => {
    const at = s.getDeclaration()?.getSourceFile().fileName;
    return !keepsPromise(checker.getReturnTypeOfSignature(s), checker, at !== undefined && owned(at));
  });
}

/**
 * Whether `met` drops a returned value (a `Result`, k.failures Results given to callbacks): every call signature of it,
 * or of its callable union members, returns `void` or `undefined`, or `unknown` or a type parameter where `owned` says
 * the signature is declared in a file E1456 reads.
 */
function dropsValue(met: ts.Type, owned: (fileName: string) => boolean): boolean {
  const target = met.getNonNullableType();
  if ((target.flags & (OPAQUE | ts.TypeFlags.TypeParameter)) !== 0) return false;
  const sigs = (target.isUnion() ? target.types : [target]).flatMap((m) => m.getCallSignatures());
  if (sigs.length === 0) return false;
  return sigs.every((sig) => {
    const r = sig.getReturnType();
    if ((r.flags & (ts.TypeFlags.Void | ts.TypeFlags.Undefined)) !== 0) return true;
    const at = sig.getDeclaration()?.getSourceFile().fileName;
    return (r.flags & (ts.TypeFlags.Unknown | ts.TypeFlags.TypeParameter)) !== 0 && at !== undefined && owned(at);
  });
}

/**
 * A listener type: a union of function types and an object type whose one member is a method (DOM's
 * `EventListenerOrEventListenerObject`, `{ handleEvent(e): void }`), each callable member returning `void` or `any`.
 * Such a parameter calls the listener as an event fires and drops what it returns.
 */
function isListenerType(t: ts.Type, checker: ts.TypeChecker): boolean {
  const target = checker.getNonNullableType(t);
  if (!target.isUnion()) return false;
  const callable = target.types.filter((m) => m.getCallSignatures().length > 0);
  const objects = target.types.filter((m) => m.getCallSignatures().length === 0);
  const methodObject = objects.some((o) => {
    const props = checker.getPropertiesOfType(o);
    return props.length === 1 && props.every((p) => checker.getTypeOfSymbol(p).getCallSignatures().length > 0);
  });
  const quiet = (r: ts.Type): boolean => (r.flags & (ts.TypeFlags.Void | ts.TypeFlags.Any)) !== 0;
  return (
    methodObject &&
    callable.length > 0 &&
    callable.every((m) => m.getCallSignatures().every((s) => quiet(checker.getReturnTypeOfSignature(s))))
  );
}

/**
 * Whether some overload of `call`'s callee declares a listener type (`isListenerType`) at argument `index`: then the
 * call registers a listener whatever overload the checker picked (`addEventListener('click', f)` resolves to one whose
 * listener returns `any`, which alone does not count as dropping).
 */
function listenerAt(call: ts.CallExpression | ts.NewExpression, index: number, checker: ts.TypeChecker): boolean {
  const callee = checker.getTypeAtLocation(call.expression);
  const sigs = ts.isNewExpression(call) ? callee.getConstructSignatures() : callee.getCallSignatures();
  return sigs.some((s) => {
    const p = s.getParameters()[index];
    return p !== undefined && isListenerType(checker.getTypeOfSymbolAtLocation(p, call), checker);
  });
}

/** A function-valued expression worth asking the checker about: a function literal, a name or a property read. */
function callbackShaped(e: ts.Expression): boolean {
  return ts.isArrowFunction(e) || ts.isFunctionExpression(e) || ts.isIdentifier(e) || ts.isPropertyAccessExpression(e);
}

/** A `Result` (as E1453 reads one): a union whose members all have `ok`, with `value` and `error` among them. */
function isResult(t: ts.Type, checker: ts.TypeChecker): boolean {
  if (!t.isUnion()) return false;
  const hasOk = t.types.every((m) => checker.getPropertyOfType(m, "ok") !== undefined);
  const hasValue = t.types.some((m) => checker.getPropertyOfType(m, "value") !== undefined);
  const hasError = t.types.some((m) => checker.getPropertyOfType(m, "error") !== undefined);
  return hasOk && hasValue && hasError;
}

/** Whether a function-valued expression returns a `Result` or a promise of one (as E1453 reads a `Result`). */
function returnsResult(e: ts.Expression, checker: ts.TypeChecker): boolean {
  const sigs = checker.getTypeAtLocation(e).getCallSignatures();
  return (
    sigs.length > 0 &&
    sigs.every((sig) => {
      const r = checker.getReturnTypeOfSignature(sig);
      return isResult(r, checker) || (isThenable(r, checker) && isResult(checker.getAwaitedType(r) ?? r, checker));
    })
  );
}

/** Whether `id` is the name a declaration gives (a variable, parameter, function or class), not a reference. */
function declares(id: ts.Identifier): boolean {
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

/** Whether the callee of `call` is `@keel/reactive`'s `scope`, through aliases. */
function isKernelCall(call: ts.CallExpression, checker: ts.TypeChecker, name: string, pkg: RegExp): boolean {
  const sym = checker.getSymbolAtLocation(call.expression);
  const target = sym !== undefined && (sym.flags & ts.SymbolFlags.Alias) !== 0 ? checker.getAliasedSymbol(sym) : sym;
  const file =
    target?.valueDeclaration?.getSourceFile().fileName ?? target?.declarations?.[0]?.getSourceFile().fileName;
  return target?.getName() === name && file !== undefined && pkg.test(file);
}

const isScopeCall = (call: ts.CallExpression, checker: ts.TypeChecker): boolean =>
  isKernelCall(call, checker, "scope", /[\\/]reactive[\\/]/);

/**
 * Whether `call` is `@keel/ctx`'s `observe` naming `'error'` in its kinds (k.ctx Observers): an observer that takes
 * errors, which k.failures Taking a failure judges. `'*'` takes none.
 */
function takesErrors(call: ts.CallExpression, checker: ts.TypeChecker): boolean {
  const kinds = call.arguments[1];
  return (
    kinds !== undefined &&
    ts.isArrayLiteralExpression(kinds) &&
    kinds.elements.some((k) => ts.isStringLiteralLike(k) && k.text === "error") &&
    isKernelCall(call, checker, "observe", /[\\/]ctx[\\/]/)
  );
}

/**
 * Whether `e` is only tested (k.floating 6): through parentheses and the operands of `&&`, `||` and `??`, it is
 * the operand of `!` or `typeof`, the condition of `if`, `while`, `do`, `for` or `?:`, or an operand of a comparison.
 */
function tested(e: ts.Expression): boolean {
  let n: ts.Node = e;
  for (;;) {
    const p = n.parent;
    if (ts.isParenthesizedExpression(p)) n = p;
    else if (
      ts.isBinaryExpression(p) &&
      (p.operatorToken.kind === ts.SyntaxKind.AmpersandAmpersandToken ||
        p.operatorToken.kind === ts.SyntaxKind.BarBarToken ||
        p.operatorToken.kind === ts.SyntaxKind.QuestionQuestionToken) &&
      tested(p)
    )
      return true;
    else break;
  }
  const p = n.parent;
  if (ts.isPrefixUnaryExpression(p) && p.operator === ts.SyntaxKind.ExclamationToken) return true;
  if (ts.isTypeOfExpression(p)) return true;
  if ((ts.isIfStatement(p) || ts.isWhileStatement(p) || ts.isDoStatement(p)) && p.expression === n) return true;
  if (ts.isForStatement(p) && p.condition === n) return true;
  if (ts.isConditionalExpression(p) && p.condition === n) return true;
  return ts.isBinaryExpression(p) && COMPARISONS.has(p.operatorToken.kind);
}

/** A method declared to return `this` (`sort`, `reverse`, `fill`): its result is its receiver, judged where it is. */
const returnsThis = (e: ts.CallExpression, checker: ts.TypeChecker): boolean => {
  const decl = checker.getResolvedSignature(e)?.getDeclaration();
  return decl !== undefined && decl.type !== undefined && decl.type.kind === ts.SyntaxKind.ThisType;
};

/** A storing call (`Object.assign(o, …)`, `m.set`, `s.add`, `ps.push`): its target is judged as a collection (rule 2). */
const assigns = (e: ts.CallExpression): boolean =>
  ts.isPropertyAccessExpression(e.expression) &&
  (STORES.has(e.expression.name.text) ||
    (e.expression.name.text === "assign" &&
      ts.isIdentifier(e.expression.expression) &&
      e.expression.expression.text === "Object"));

/** A generic type instance (`Map<string, T>`), whose type arguments `getTypeArguments` reads. */
function isReference(t: ts.Type): t is ts.TypeReference {
  const flags: unknown = Reflect.get(t, "objectFlags");
  return (t.flags & ts.TypeFlags.Object) !== 0 && typeof flags === "number" && (flags & ts.ObjectFlags.Reference) !== 0;
}

/**
 * Whether a call's result holds a promise anywhere reading it reaches (k.floating 1): a property, an element, a
 * tuple member, an index signature, a union or intersection member, or a type argument of a generic instance
 * (`Map`, `Set`, `Record`, `Array`, `ReadonlyArray`), at any depth, each type visited once. A function type holds
 * none, since nothing ran. A default library's non-generic object type (the DOM's) is not looked into.
 */
function holds(t: ts.Type, checker: ts.TypeChecker, seen: Set<ts.Type> = new Set()): boolean {
  if (seen.has(t)) return false;
  seen.add(t);
  if (isThenable(t, checker)) return true;
  if ((t.flags & OPAQUE) !== 0) return false;
  if (t.isUnionOrIntersection()) return t.types.some((m) => holds(m, checker, seen));
  if ((t.flags & ts.TypeFlags.Object) === 0 || t.getCallSignatures().length > 0) return false;
  if (isReference(t) && checker.getTypeArguments(t).some((a) => holds(a, checker, seen))) return true;
  if (checker.getIndexInfosOfType(t).some((info) => holds(info.type, checker, seen))) return true;
  const lib = t.getSymbol()?.declarations?.some((d) => /[\\/]typescript[\\/]lib[\\/]/.test(d.getSourceFile().fileName));
  if (lib === true) return false;
  return checker.getPropertiesOfType(t).some((p) => {
    const pt = checker.getTypeOfSymbol(p);
    return pt.getCallSignatures().length === 0 && holds(pt, checker, seen);
  });
}

/** Whether `d`'s statement is exported (`export const`). */
const exported = (d: ts.VariableDeclaration): boolean => {
  const list = d.parent;
  const stmt = ts.isVariableDeclarationList(list) ? list.parent : undefined;
  return (
    stmt !== undefined &&
    ts.isVariableStatement(stmt) &&
    stmt.modifiers?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword) === true
  );
};

/** The names a binding declares, each with its own node. */
function names(n: ts.BindingName, out: ts.Identifier[]): void {
  if (ts.isIdentifier(n)) out.push(n);
  else for (const el of n.elements) if (!ts.isOmittedExpression(el)) names(el.name, out);
}

/** Whether an identifier is written to, not read: the target of a plain `=`. */
const written = (id: ts.Identifier): boolean => {
  let n: ts.Node = id;
  while (ts.isParenthesizedExpression(n.parent)) n = n.parent;
  const p = n.parent;
  return ts.isBinaryExpression(p) && p.operatorToken.kind === ts.SyntaxKind.EqualsToken && p.left === n;
};

/**
 * E1456 (k.errors Floating promises): a promise or promise array that is an expression statement's value (through
 * parentheses, `void`, comma operands and the branches of `?:`, `&&`, `||` and `??`) in a statement `skip` (E1453's)
 * does not hold, and inside any `await` operand each comma operand but the last and each `void` operand; a binding,
 * not exported, whose promise nothing reads (E1453 for a `Result`); and a function returning a promise given as a
 * call's argument, a JSX attribute's value or an object literal's property or method where the function type it meets
 * drops the promise (`owned` says which files' `unknown` counts as dropping). A statement directly in an `async` body
 * carries the `await` fix only where the `await` reaches the promise itself.
 */
export function floatingPromises(
  sf: ts.SourceFile,
  checker: ts.TypeChecker,
  skip: ReadonlySet<number>,
  owned: (fileName: string) => boolean = () => false,
): Floating[] {
  const out: Floating[] = [];
  const reported = new Set<ts.Node>();
  /** The type a call's parameter `index` is declared with, where the callee is declared in a file E1456 reads. */
  const declaredAt = (call: ts.CallExpression | ts.NewExpression, index: number): ts.Type | undefined => {
    const decl = checker.getResolvedSignature(call)?.getDeclaration();
    if (decl === undefined || !owned(decl.getSourceFile().fileName)) return undefined;
    const param = decl.parameters[index];
    if (param?.type === undefined) return undefined;
    const declared = checker.getTypeFromTypeNode(param.type);
    // A type parameter the callee returns is passed on (`unsafe<T>(reason, f: () => T): T`): only one it drops counts.
    const returned = decl.type?.getText() ?? "";
    const passedOn = declared.getCallSignatures().some((sig) => {
      const r = sig.getReturnType();
      return (r.flags & ts.TypeFlags.TypeParameter) !== 0 && new RegExp(`\\b${r.symbol.name}\\b`).test(returned);
    });
    return passedOn ? undefined : declared;
  };
  const judgeCallback = (
    e: ts.Expression | undefined,
    call?: ts.CallExpression | ts.NewExpression,
    index = -1,
  ): void => {
    if (e === undefined || !callbackShaped(e)) return;
    // A call that floats as a statement is that site's one diagnostic: its callbacks are not reported again.
    if (call !== undefined && reported.has(call)) return;
    const promise = returnsPromise(e, checker);
    const result = returnsResult(e, checker);
    if (!promise && !result) return;
    const met = checker.getContextualType(e);
    const declared = call === undefined ? undefined : declaredAt(call, index);
    const drops = (t: ts.Type, own: (fileName: string) => boolean): boolean =>
      result ? dropsValue(t, own) : dropsType(t, checker, own);
    const dropped =
      (met !== undefined && drops(met, owned)) ||
      (declared !== undefined && drops(declared, () => true)) ||
      (call !== undefined && listenerAt(call, index, checker));
    if (!dropped) return;
    if (result) out.push({ at: e.getStart(sf), message: RESULT_DROPPED, fix: null, code: "E1453" });
    else out.push({ at: e.getStart(sf), message: DROPPED, fix: null, code: "E1456" });
  };
  /** An `async` function assigned to an `on…` property a DOM declaration types `((ev) => any) | null` (`el.onclick`). */
  const judgeAssigned = (left: ts.Expression, right: ts.Expression): void => {
    if (!ts.isPropertyAccessExpression(left) && !ts.isElementAccessExpression(left)) return;
    if (!callbackShaped(right) || !returnsPromise(right, checker)) {
      judgeCallback(right);
      return;
    }
    const prop = checker.getSymbolAtLocation(ts.isPropertyAccessExpression(left) ? left.name : left.argumentExpression);
    const dom =
      prop?.name.startsWith("on") === true &&
      (prop.declarations ?? []).some((d) => /lib\.dom(\.[\w.]+)?\.d\.ts$/.test(d.getSourceFile().fileName));
    if (dom) out.push({ at: right.getStart(sf), message: DROPPED, fix: null, code: "E1456" });
    else judgeCallback(right);
  };
  /** A scope's `onError` or an `'error'` observer that does not read its parameter (k.failures Reading): at the function. */
  const judgeOnError = (value: ts.Expression, message = ON_ERROR): void => {
    let fn: ts.ArrowFunction | ts.FunctionExpression | ts.FunctionDeclaration | undefined;
    if (ts.isArrowFunction(value) || ts.isFunctionExpression(value)) fn = value;
    else if (ts.isIdentifier(value)) {
      const sym = checker.getSymbolAtLocation(value);
      const target =
        sym !== undefined && (sym.flags & ts.SymbolFlags.Alias) !== 0 ? checker.getAliasedSymbol(sym) : sym;
      const decl = target?.valueDeclaration;
      if (decl === undefined || !owned(decl.getSourceFile().fileName)) return;
      if (ts.isFunctionDeclaration(decl)) fn = decl;
      else if (ts.isVariableDeclaration(decl) && decl.initializer !== undefined) {
        const init = decl.initializer;
        if (ts.isArrowFunction(init) || ts.isFunctionExpression(init)) fn = init;
      }
    }
    if (fn === undefined || fn.body === undefined) return;
    if (!readsParam(fn, fn.getSourceFile(), checker))
      out.push({ at: value.getStart(sf), message, fix: null, code: "E1456" });
  };
  /** Each element of `Promise.race`'s array that can reject and that nothing else reads: a dropped loser. */
  const judgeRace = (call: ts.CallExpression): void => {
    const arr = call.arguments[0];
    if (arr === undefined || !ts.isArrayLiteralExpression(arr)) return;
    for (const el of arr.elements) {
      let x: ts.Expression = el;
      while (ts.isParenthesizedExpression(x)) x = x.expression;
      const t = checker.getTypeAtLocation(x);
      if (!isThenable(t, checker) || isResult(checker.getAwaitedType(t) ?? t, checker)) continue;
      if (ts.isIdentifier(x) && readsBeyond(x)) continue;
      out.push({ at: el.getStart(sf), message: RACE, fix: null, code: "E1456" });
    }
  };
  /** Whether the binding `id` names is read anywhere but at `id`. */
  const readsBeyond = (id: ts.Identifier): boolean => {
    const sym = checker.getSymbolAtLocation(id);
    let found = false;
    const scan = (n: ts.Node): void => {
      if (found) return;
      if (ts.isIdentifier(n) && n !== id && n.text === id.text && !written(n) && !declares(n)) {
        if (referencedSymbol(n, checker) === sym) found = true;
      }
      ts.forEachChild(n, scan);
    };
    scan(sf);
    return found;
  };
  /** A storing call (`ps.push(p)`, `m.set(k, p)`, `s.add(p)`, `Object.assign(o, { a: p })`): its target binding. */
  const storeTarget = (call: ts.CallExpression): ts.Identifier | undefined => {
    const callee = call.expression;
    if (!ts.isPropertyAccessExpression(callee)) return undefined;
    const name = callee.name.text;
    let target: ts.Expression | undefined;
    let stored: readonly ts.Expression[] = [];
    if (ts.isIdentifier(callee.expression) && callee.expression.text === "Object" && name === "assign") {
      target = call.arguments[0];
      stored = call.arguments
        .slice(1)
        .flatMap((a) =>
          ts.isObjectLiteralExpression(a)
            ? a.properties.filter(ts.isPropertyAssignment).map((p) => p.initializer)
            : [a],
        );
    } else {
      const from = STORES.get(name);
      if (from === undefined) return undefined;
      target = callee.expression;
      const t = checker.getNonNullableType(checker.getTypeAtLocation(target));
      const kind = t.getSymbol()?.getName();
      const fits = name === "set" ? kind === "Map" : name === "add" ? kind === "Set" : checker.isArrayType(t);
      if (!fits) return undefined;
      stored = call.arguments.slice(from);
    }
    if (target === undefined || !ts.isIdentifier(target)) return undefined;
    return stored.some((v) => isThenable(checker.getTypeAtLocation(v), checker)) ? target : undefined;
  };
  const judgeMethod = (m: ts.MethodDeclaration): void => {
    if (!ts.isObjectLiteralExpression(m.parent) || !returnsPromise(m, checker)) return;
    const objType = checker.getContextualType(m.parent);
    const name = m.name.getText(sf);
    const prop =
      objType === undefined ? undefined : checker.getPropertyOfType(checker.getNonNullableType(objType), name);
    if (prop === undefined) return;
    if (dropsType(checker.getTypeOfSymbolAtLocation(prop, m), checker, owned))
      out.push({ at: m.getStart(sf), message: DROPPED, fix: null, code: "E1456" });
  };
  /** Each comma operand but the last and each `void` operand inside an `await` operand, judged as a statement's value. */
  const judgeAwaited = (e: ts.Expression): void => {
    let x = e;
    while (ts.isParenthesizedExpression(x)) x = x.expression;
    const found: Leaf[] = [];
    if (ts.isBinaryExpression(x) && x.operatorToken.kind === ts.SyntaxKind.CommaToken) {
      leaves(x.left, found, false, false);
      judgeAwaited(x.right);
    } else if (ts.isVoidExpression(x)) leaves(x.expression, found, false, false);
    for (const l of found)
      if (floats(l.e, checker)) out.push({ at: l.e.getStart(sf), message: STATEMENT, fix: null, code: "E1456" });
  };
  const candidates: { readonly id: ts.Identifier; readonly code: "E1456" | "E1453" }[] = [];
  const stores: ts.Identifier[] = [];
  const visit = (n: ts.Node): void => {
    // A `Result` statement is E1453's alone; under `void` its promise is E1456's too (k.floating 1).
    if (ts.isExpressionStatement(n) && (!skip.has(n.getStart(sf)) || ts.isVoidExpression(n.expression))) {
      const found: Leaf[] = [];
      leaves(n.expression, found, true, true);
      const floating = found.filter((l) => floats(l.e, checker));
      // The fix only where `await` reaches the promise itself, and only when it reaches every floating one.
      const fix =
        floating.length > 0 &&
        inAsyncBody(n) &&
        floating.every((l) => {
          const t = checker.getTypeAtLocation(l.e);
          return l.reached && (isThenable(t, checker) || isPromiseArray(t, checker));
        })
          ? awaitEdits(n.expression, sf, checker)
          : null;
      for (const l of floating) reported.add(l.e);
      floating.forEach((l, i) =>
        out.push({ at: l.e.getStart(sf), message: STATEMENT, fix: i === 0 ? fix : null, code: "E1456" }),
      );
    } else if (ts.isAwaitExpression(n)) {
      judgeAwaited(n.expression);
    } else if (ts.isVoidExpression(n)) {
      // The operand of `void` anywhere: its promise is discarded.
      const found: Leaf[] = [];
      leaves(n.expression, found, false, false);
      for (const l of found)
        if (!skip.has(l.e.getStart(sf)) && !reported.has(l.e) && floats(l.e, checker))
          out.push({ at: l.e.getStart(sf), message: STATEMENT, fix: null, code: "E1456" });
    }
    // A call whose type includes a promise, only tested (`!`, `typeof`, a condition, a comparison): rule 6.
    if (
      ts.isCallExpression(n) &&
      !skip.has(n.getStart(sf)) &&
      tested(n) &&
      isThenable(checker.getTypeAtLocation(n), checker)
    )
      out.push({ at: n.getStart(sf), message: TESTED, fix: null, code: "E1456" });
    if (ts.isCallExpression(n) || ts.isNewExpression(n)) {
      (n.arguments ?? []).forEach((a, i) => judgeCallback(a, n, i));
      if (ts.isCallExpression(n)) {
        const observer = n.arguments[2];
        if (observer !== undefined && takesErrors(n, checker)) judgeOnError(observer, OBSERVER);
        const callee = n.expression;
        if (
          ts.isPropertyAccessExpression(callee) &&
          callee.name.text === "race" &&
          ts.isIdentifier(callee.expression) &&
          callee.expression.text === "Promise"
        )
          judgeRace(n);
        const target = storeTarget(n);
        if (target !== undefined) stores.push(target);
      }
    } else if (ts.isJsxAttribute(n)) {
      const init = n.initializer;
      if (init !== undefined && ts.isJsxExpression(init)) judgeCallback(init.expression);
    } else if (ts.isPropertyAssignment(n) && ts.isObjectLiteralExpression(n.parent)) {
      const call = n.parent.parent;
      if (n.name.getText(sf) === "onError" && ts.isCallExpression(call) && isScopeCall(call, checker))
        judgeOnError(n.initializer);
      else judgeCallback(n.initializer);
    } else if (ts.isShorthandPropertyAssignment(n)) {
      judgeCallback(n.name);
    } else if (ts.isMethodDeclaration(n)) {
      judgeMethod(n);
    } else if (ts.isArrayLiteralExpression(n)) {
      for (const el of n.elements) judgeCallback(el);
    } else if (ts.isBinaryExpression(n) && n.operatorToken.kind === ts.SyntaxKind.EqualsToken) {
      judgeAssigned(n.left, n.right);
    } else if (ts.isVariableDeclaration(n) && n.initializer !== undefined && !exported(n)) {
      const ids: ts.Identifier[] = [];
      names(n.name, ids);
      for (const id of ids) {
        // A plain name is judged by its initializer's type, whatever the binding's declared type says.
        const t = checker.getTypeAtLocation(ts.isIdentifier(n.name) ? n.initializer : id);
        if (isThenable(t, checker) || isPromiseArray(t, checker)) {
          const awaited = checker.getAwaitedType(t) ?? t;
          candidates.push({ id, code: isResult(awaited, checker) ? "E1453" : "E1456" });
        } else if (isResult(t, checker)) candidates.push({ id, code: "E1453" });
      }
    }
    ts.forEachChild(n, visit);
  };
  visit(sf);
  if (candidates.length > 0) {
    // A binding something reads is passed on; reads are the checker's references to its symbol, a write excluded.
    const wanted = new Map<string, { readonly id: ts.Identifier; readonly code: "E1456" | "E1453" }[]>();
    for (const c of candidates) wanted.set(c.id.text, [...(wanted.get(c.id.text) ?? []), c]);
    const read = new Set<ts.Symbol>();
    const testedOnly = new Set<ts.Symbol>();
    const own = new Set(candidates.map((c) => c.id));
    const scan = (n: ts.Node): void => {
      if (ts.isIdentifier(n) && wanted.has(n.text) && !own.has(n) && !written(n)) {
        const s = ts.isShorthandPropertyAssignment(n.parent)
          ? checker.getShorthandAssignmentValueSymbol(n.parent)
          : ts.isExportSpecifier(n.parent)
            ? checker.getExportSpecifierLocalTargetSymbol(n.parent)
            : checker.getSymbolAtLocation(n);
        // A use that only tests the promise (rule 6) reads none of it.
        if (s !== undefined && tested(n)) testedOnly.add(s);
        else if (s !== undefined) read.add(s);
      }
      ts.forEachChild(n, scan);
    };
    scan(sf);
    for (const c of candidates) {
      const s = checker.getSymbolAtLocation(c.id);
      if (s !== undefined && read.has(s)) continue;
      const message = c.code === "E1453" ? RESULT_DISCARDED : s !== undefined && testedOnly.has(s) ? TESTED : STATEMENT;
      out.push({ at: c.id.getStart(sf), message, fix: null, code: c.code });
    }
  }
  // A collection a promise is stored in, local and not exported, judged as a binding: read only as a store's target.
  const receivers = new Set<ts.Node>(stores);
  const judged = new Set<ts.Symbol>();
  for (const target of stores) {
    const sym = checker.getSymbolAtLocation(target);
    const decl = sym?.valueDeclaration;
    if (sym === undefined || judged.has(sym)) continue;
    judged.add(sym);
    if (decl === undefined || !ts.isVariableDeclaration(decl) || exported(decl)) continue;
    let read = false;
    const scan = (n: ts.Node): void => {
      if (read) return;
      if (ts.isIdentifier(n) && n.text === target.text && !receivers.has(n) && !written(n) && !declares(n))
        if (referencedSymbol(n, checker) === sym) read = true;
      ts.forEachChild(n, scan);
    };
    scan(sf);
    if (!read) out.push({ at: target.getStart(sf), message: STATEMENT, fix: null, code: "E1456" });
  }
  const seen = new Set<string>();
  return out.filter((f) => {
    const key = `${f.code} ${String(f.at)} ${f.message}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
