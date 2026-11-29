import ts from "typescript";
import { typeArgumentsOf } from "../../unsafe/typeArgumentsOf.ts";
import type { Edit } from "../types/Edit.ts";
import type { Floating } from "./Floating.ts";
import type { Stored } from "./Stored.ts";
import { isResultType as isResult } from "./isResultType.ts";
import { isTested as tested } from "./isTested.ts";
import { isThenableType as isThenable } from "./isThenableType.ts";
import { levels } from "./levels.ts";
import { readsParam } from "./readsParam.ts";
import { referencedSymbol } from "./referencedSymbol.ts";

const STATEMENT = "promise not awaited, returned or passed on";
const DROPPED = "async function given where its promise is dropped: await the calls, or take a Handler";
const LISTENER = "async listener drops its promise: use a Handler (JSX, on), or out.task in hostCode";
const TIMER = "async function given to a timer: await ctx.clock.after(ms, signal) in a task, or out.task";
const RACE = "the losers of a race are dropped";
const TESTED = "promise tested, not awaited: const p = f(); if (p) await p";
const ON_ERROR = "onError does not read the error";
const OBSERVER = "error observer does not read the event";
const RESULT_DROPPED = "Result returned where it is dropped";
const OPAQUE = ts.TypeFlags.Any | ts.TypeFlags.Unknown;
const NOTHING = ts.TypeFlags.Undefined | ts.TypeFlags.Null | ts.TypeFlags.Void;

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
    (ts.isCallExpression(e) && !returnsThis(e, checker) && holds(t, checker))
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

/** A function-valued expression worth asking the checker about: a function literal, a name, a property read, or a `bind` of one. */
function callbackShaped(e: ts.Expression): boolean {
  if (ts.isCallExpression(e) && ts.isPropertyAccessExpression(e.expression) && e.expression.name.text === "bind")
    return callbackShaped(e.expression.expression);
  return ts.isArrowFunction(e) || ts.isFunctionExpression(e) || ts.isIdentifier(e) || ts.isPropertyAccessExpression(e);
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

/** A method declared to return `this` (`sort`, `reverse`, `fill`): its result is its receiver, judged where it is. */
const returnsThis = (e: ts.CallExpression, checker: ts.TypeChecker): boolean => {
  const decl = checker.getResolvedSignature(e)?.getDeclaration();
  return decl !== undefined && decl.type !== undefined && decl.type.kind === ts.SyntaxKind.ThisType;
};

const LIB = /[\\/]typescript[\\/]lib[\\/]/;
/** The default library's generic types whose type arguments are what a value of them holds (k.floating 1). */
const READ_ARGUMENTS = new Set(["Map", "Set"]);

/**
 * Whether the type arguments of `t` are read as what it holds: an array, a tuple, or the default library's `Map` or
 * `Set`. Any other generic type holds what its properties and index signatures hold, and its type arguments only
 * through them; `Record` is a mapped type, read by its properties.
 */
function readsArguments(t: ts.Type, lib: boolean, checker: ts.TypeChecker): boolean {
  if (checker.isArrayType(t) || checker.isTupleType(t)) return true;
  const name = t.getSymbol()?.getName();
  return lib && name !== undefined && READ_ARGUMENTS.has(name);
}

/**
 * Whether a call's result holds a promise anywhere reading it reaches (k.floating 1): a property, an element, a
 * tuple member, an index signature, a union or intersection member, or a type argument of `Map`, `Set`, `Array` or
 * `ReadonlyArray` (`Record` is read by its properties), each type visited once, five levels of one declaration deep
 * at most (`levels`). A type argument of any other generic type holds nothing by itself. A function type holds none,
 * since nothing ran. A default library's object type is not looked into but for those type arguments and its index
 * signatures.
 */
function holds(start: ts.Type, checker: ts.TypeChecker): boolean {
  const seen = new Set<ts.Type>();
  const guard = levels();
  const walk = (t: ts.Type): boolean => {
    if (seen.has(t)) return false;
    if (isThenable(t, checker)) return true;
    if ((t.flags & OPAQUE) !== 0) return false;
    if (t.isUnionOrIntersection()) {
      seen.add(t);
      return t.types.some(walk);
    }
    if ((t.flags & ts.TypeFlags.Object) === 0 || t.getCallSignatures().length > 0) return false;
    // A type the bound turns away is not seen: reached again in fewer levels, it is read then.
    if (!guard.enter(t)) return false;
    seen.add(t);
    const found = parts(t);
    guard.leave(t);
    return found;
  };
  const parts = (t: ts.Type): boolean => {
    const lib = t.getSymbol()?.declarations?.some((d) => LIB.test(d.getSourceFile().fileName)) === true;
    if (readsArguments(t, lib, checker) && typeArgumentsOf(t, checker).some(walk)) return true;
    if (checker.getIndexInfosOfType(t).some((info) => walk(info.type))) return true;
    if (lib) return false;
    return checker.getPropertiesOfType(t).some((p) => {
      const pt = checker.getTypeOfSymbol(p);
      return pt.getCallSignatures().length === 0 && walk(pt);
    });
  };
  return walk(start);
}

/** Whether an identifier is written to, not read: the target of a plain `=`. */
const written = (id: ts.Identifier): boolean => {
  let n: ts.Node = id;
  while (ts.isParenthesizedExpression(n.parent)) n = n.parent;
  const p = n.parent;
  return ts.isBinaryExpression(p) && p.operatorToken.kind === ts.SyntaxKind.EqualsToken && p.left === n;
};

/** Through parentheses and casts (`as`, `satisfies`, a type assertion): a function is read where it is given. */
function uncast(e: ts.Expression): ts.Expression {
  let x = e;
  while (
    ts.isParenthesizedExpression(x) ||
    ts.isAsExpression(x) ||
    ts.isSatisfiesExpression(x) ||
    ts.isTypeAssertionExpression(x)
  )
    x = x.expression;
  return x;
}

/** Whether `met` is `Function`, alone or in a union with no function type (`setTimeout`'s `string | Function`). */
function isFunctionInterface(met: ts.Type, checker: ts.TypeChecker): boolean {
  const target = checker.getNonNullableType(met);
  const members = target.isUnion() ? target.types : [target];
  return (
    members.every((m) => m.getCallSignatures().length === 0) &&
    members.some(
      (m) =>
        m.getSymbol()?.getName() === "Function" &&
        m.getSymbol()?.declarations?.some((d) => /[\\/]typescript[\\/]lib[\\/]/.test(d.getSourceFile().fileName)),
    )
  );
}

/** Whether `call` is the platform's `setTimeout` or `setInterval`, by its declaration in a declaration file. */
function isTimerCall(call: ts.CallExpression | ts.NewExpression, checker: ts.TypeChecker): boolean {
  const callee = ts.isPropertyAccessExpression(call.expression) ? call.expression.name : call.expression;
  if (!ts.isIdentifier(callee) || (callee.text !== "setTimeout" && callee.text !== "setInterval")) return false;
  const decls = checker.getSymbolAtLocation(callee)?.declarations ?? [];
  return decls.length > 0 && decls.every((d) => d.getSourceFile().isDeclarationFile);
}

/**
 * E1456 (k.floating): a promise or promise array that is an expression statement's value (through parentheses,
 * `void`, comma operands and the branches of `?:`, `&&`, `||` and `??`) in a statement `skip` (E1453's) does not hold,
 * and inside any `await` operand each comma operand but the last and each `void` operand; a function returning a
 * promise, read through a cast, given as a call's argument, a JSX attribute's value, an object literal's property or
 * method, an array literal's element or a name's initializer where the type it meets drops the promise (`owned` says
 * which files' `unknown` counts as dropping); a scope's `onError` or an `error` observer that reads nothing; a race's
 * losers. `stored` holds the stored and lost carriers (k.stored, k.given): its diagnostics are reported with these,
 * and no statement rule reports a use of a place. A statement directly in an `async` body carries the `await` fix only
 * where the `await` reaches the promise itself; an `async` listener in a `hostCode` `mount` carries the `out.task` fix.
 */
export function floatingPromises(
  sf: ts.SourceFile,
  checker: ts.TypeChecker,
  skip: ReadonlySet<number>,
  owned: (fileName: string) => boolean,
  stored: Stored,
): Floating[] {
  const out: Floating[] = [];
  const reported = new Set<ts.Node>();
  /** A leaf that floats and is no use of a place (k.given Lost: a use in a position that reads nothing is not reported there). */
  const floating = (e: ts.Expression): boolean => !stored.uses.has(e) && floats(e, checker);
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
  /**
   * The fix of an `async` arrow function with a block body given to `addEventListener` inside the `mount` of a
   * `hostCode` call whose third parameter is a name: `async (e) => { … }` becomes `(e) => <name>.task(async () => { … })`.
   */
  const mountFix = (
    fn: ts.Expression,
    call: ts.CallExpression | ts.NewExpression | undefined,
  ): readonly Edit[] | null => {
    if (call === undefined || !ts.isCallExpression(call) || !ts.isArrowFunction(fn) || !ts.isBlock(fn.body))
      return null;
    const callee = call.expression;
    if (!ts.isPropertyAccessExpression(callee) || callee.name.text !== "addEventListener") return null;
    const marker = fn.modifiers?.find((m) => m.kind === ts.SyntaxKind.AsyncKeyword);
    if (marker === undefined || fn.type !== undefined || fn.typeParameters !== undefined) return null;
    for (let n: ts.Node = call; n.parent !== undefined; n = n.parent) {
      if (!ts.isMethodDeclaration(n) && !ts.isArrowFunction(n) && !ts.isFunctionExpression(n)) continue;
      const member = ts.isMethodDeclaration(n) ? n : n.parent;
      if (!ts.isMethodDeclaration(member) && !ts.isPropertyAssignment(member)) continue;
      const literal = member.parent;
      if (member.name.getText(sf) !== "mount" || !ts.isObjectLiteralExpression(literal)) continue;
      const host = literal.parent;
      if (!ts.isCallExpression(host) || !isKernelCall(host, checker, "hostCode", /[\\/]ui[\\/]/)) continue;
      const third = n.parameters[2];
      if (third === undefined || !ts.isIdentifier(third.name)) return null;
      const params = sf.text.slice(marker.end, fn.equalsGreaterThanToken.getStart(sf)).trim();
      return [
        {
          start: fn.getStart(sf),
          end: fn.body.getStart(sf),
          text: `${params} => ${third.name.text}.task(async () => `,
        },
        { start: fn.body.end, end: fn.body.end, text: ")" },
      ];
    }
    return null;
  };
  /** Whether the object literal holding `member` meets a listener type: its `handleEvent` is the listener. */
  const listenerMember = (member: ts.ObjectLiteralElementLike): boolean => {
    const literal = member.parent;
    if (member.name?.getText(sf) !== "handleEvent" || !ts.isObjectLiteralExpression(literal)) return false;
    const met = checker.getContextualType(literal);
    if (met !== undefined && isListenerType(met, checker)) return true;
    const call = literal.parent;
    return (
      (ts.isCallExpression(call) || ts.isNewExpression(call)) &&
      listenerAt(call, call.arguments?.indexOf(literal) ?? -1, checker)
    );
  };
  const judgeCallback = (
    given: ts.Expression | undefined,
    call?: ts.CallExpression | ts.NewExpression,
    index = -1,
    member?: ts.ObjectLiteralElementLike,
  ): void => {
    if (given === undefined) return;
    const e = uncast(given);
    if (!callbackShaped(e)) return;
    // A call that floats as a statement is that site's one diagnostic: its callbacks are not reported again.
    if (call !== undefined && reported.has(call)) return;
    const promise = returnsPromise(e, checker);
    const result = returnsResult(e, checker);
    if (!promise && !result) return;
    const met = checker.getContextualType(given);
    const declared = call === undefined ? undefined : declaredAt(call, index);
    const drops = (t: ts.Type, own: (fileName: string) => boolean): boolean =>
      result ? dropsValue(t, own) : dropsType(t, checker, own);
    const listener =
      (call !== undefined && listenerAt(call, index, checker)) || (member !== undefined && listenerMember(member));
    const timer =
      !result &&
      ((met !== undefined && isFunctionInterface(met, checker)) || (call !== undefined && isTimerCall(call, checker)));
    const dropped =
      listener ||
      timer ||
      (met !== undefined && drops(met, owned)) ||
      (declared !== undefined && drops(declared, () => true));
    if (!dropped) return;
    if (result) out.push({ at: e.getStart(sf), message: RESULT_DROPPED, fix: null, code: "E1453" });
    else if (listener) out.push({ at: e.getStart(sf), message: LISTENER, fix: mountFix(e, call), code: "E1456" });
    else out.push({ at: e.getStart(sf), message: timer ? TIMER : DROPPED, fix: null, code: "E1456" });
  };
  /** An `async` function assigned to an `on…` property a DOM declaration types `((ev) => any) | null` (`el.onclick`). */
  const judgeAssigned = (left: ts.Expression, right: ts.Expression): void => {
    if (!ts.isPropertyAccessExpression(left) && !ts.isElementAccessExpression(left)) return;
    const fn = uncast(right);
    if (!callbackShaped(fn) || !returnsPromise(fn, checker)) {
      judgeCallback(right);
      return;
    }
    const prop = checker.getSymbolAtLocation(ts.isPropertyAccessExpression(left) ? left.name : left.argumentExpression);
    const dom =
      prop?.name.startsWith("on") === true &&
      (prop.declarations ?? []).some((d) => /lib\.dom(\.[\w.]+)?\.d\.ts$/.test(d.getSourceFile().fileName));
    if (dom) out.push({ at: fn.getStart(sf), message: LISTENER, fix: null, code: "E1456" });
    else judgeCallback(right);
  };
  /** A function returning a promise that initializes a name whose written type is `any` or `unknown`, or a function type that drops it. */
  const judgeNamed = (d: ts.VariableDeclaration): void => {
    if (d.type === undefined || d.initializer === undefined) return;
    const fn = uncast(d.initializer);
    const opaque = d.type.kind === ts.SyntaxKind.AnyKeyword || d.type.kind === ts.SyntaxKind.UnknownKeyword;
    if (!opaque) judgeCallback(d.initializer);
    else if (callbackShaped(fn) && returnsPromise(fn, checker))
      out.push({ at: fn.getStart(sf), message: DROPPED, fix: null, code: "E1456" });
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
  const judgeMethod = (m: ts.MethodDeclaration): void => {
    if (!ts.isObjectLiteralExpression(m.parent) || !returnsPromise(m, checker)) return;
    const objType = checker.getContextualType(m.parent);
    const name = m.name.getText(sf);
    const target = objType === undefined ? undefined : checker.getNonNullableType(objType);
    // A union is met by its members that have the member (`EventListenerOrEventListenerObject`'s `handleEvent`).
    const prop = (target === undefined ? [] : target.isUnion() ? target.types : [target])
      .map((t) => checker.getPropertyOfType(t, name))
      .find((x) => x !== undefined);
    if (prop === undefined) return;
    if (dropsType(checker.getTypeOfSymbolAtLocation(prop, m), checker, owned))
      out.push({ at: m.getStart(sf), message: listenerMember(m) ? LISTENER : DROPPED, fix: null, code: "E1456" });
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
      if (floating(l.e)) out.push({ at: l.e.getStart(sf), message: STATEMENT, fix: null, code: "E1456" });
  };
  const visit = (n: ts.Node): void => {
    // A `Result` statement is E1453's alone; under `void` its promise is E1456's too (k.floating 1).
    if (ts.isExpressionStatement(n) && (!skip.has(n.getStart(sf)) || ts.isVoidExpression(n.expression))) {
      const found: Leaf[] = [];
      leaves(n.expression, found, true, true);
      const afloat = found.filter((l) => floating(l.e));
      // The fix only where `await` reaches the promise itself, and only when it reaches every floating one.
      const fix =
        afloat.length > 0 &&
        inAsyncBody(n) &&
        afloat.every((l) => {
          const t = checker.getTypeAtLocation(l.e);
          return l.reached && (isThenable(t, checker) || isPromiseArray(t, checker));
        })
          ? awaitEdits(n.expression, sf, checker)
          : null;
      for (const l of afloat) reported.add(l.e);
      afloat.forEach((l, i) =>
        out.push({ at: l.e.getStart(sf), message: STATEMENT, fix: i === 0 ? fix : null, code: "E1456" }),
      );
    } else if (ts.isAwaitExpression(n)) {
      judgeAwaited(n.expression);
    } else if (ts.isVoidExpression(n)) {
      // The operand of `void` anywhere: its promise is discarded.
      const found: Leaf[] = [];
      leaves(n.expression, found, false, false);
      for (const l of found)
        if (!skip.has(l.e.getStart(sf)) && !reported.has(l.e) && floating(l.e))
          out.push({ at: l.e.getStart(sf), message: STATEMENT, fix: null, code: "E1456" });
    }
    // A call whose type includes a promise, only tested (`!`, `typeof`, a condition, a comparison): rule 6.
    if (
      ts.isCallExpression(n) &&
      !skip.has(n.getStart(sf)) &&
      !stored.uses.has(n) &&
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
      }
    } else if (ts.isJsxAttribute(n)) {
      const init = n.initializer;
      if (init !== undefined && ts.isJsxExpression(init)) judgeCallback(init.expression);
    } else if (ts.isPropertyAssignment(n) && ts.isObjectLiteralExpression(n.parent)) {
      const call = n.parent.parent;
      if (n.name.getText(sf) === "onError" && ts.isCallExpression(call) && isScopeCall(call, checker))
        judgeOnError(n.initializer);
      else judgeCallback(n.initializer, undefined, -1, n);
    } else if (ts.isShorthandPropertyAssignment(n)) {
      judgeCallback(n.name);
    } else if (ts.isMethodDeclaration(n)) {
      judgeMethod(n);
    } else if (ts.isArrayLiteralExpression(n)) {
      for (const el of n.elements) judgeCallback(el);
    } else if (ts.isBinaryExpression(n) && n.operatorToken.kind === ts.SyntaxKind.EqualsToken) {
      judgeAssigned(n.left, n.right);
    } else if (ts.isVariableDeclaration(n)) {
      judgeNamed(n);
    }
    ts.forEachChild(n, visit);
  };
  visit(sf);
  // A made value in a position that reads nothing is one diagnostic: a statement rule's, where one sits there.
  const taken = new Set(out.map((f) => f.at));
  for (const f of stored.found) if (f.soft !== true || (!taken.has(f.at) && !skip.has(f.at))) out.push(f);
  const seen = new Set<string>();
  return out.filter((f) => {
    const key = `${f.code} ${String(f.at)} ${f.message}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
