import ts from "typescript";
import type { Edit } from "../types/Edit.ts";
import type { Floating } from "./Floating.ts";

const STATEMENT = "promise not awaited, returned or passed on";
const DROPPED = "async function given where its promise is dropped";

const OPAQUE = ts.TypeFlags.Any | ts.TypeFlags.Unknown;

/** A type with a callable `then` member, or a union holding one; `any` and `unknown` are not (k.errors Floating promises). */
function isThenable(t: ts.Type, checker: ts.TypeChecker): boolean {
  if ((t.flags & OPAQUE) !== 0) return false;
  if (t.isUnion()) return t.types.some((m) => isThenable(m, checker));
  const then = checker.getPropertyOfType(t, "then");
  if (then === undefined) return false;
  return checker.getTypeOfSymbol(then).getCallSignatures().length > 0;
}

/** A call that owns the rejection of the promise it is called on: `.then(f, g)` with two arguments, or `.catch(g)`. */
function handledChain(e: ts.Expression): boolean {
  if (!ts.isCallExpression(e) || !ts.isPropertyAccessExpression(e.expression)) return false;
  const name = e.expression.name.text;
  return (name === "then" && e.arguments.length >= 2) || (name === "catch" && e.arguments.length >= 1);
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

/** The expressions a statement's value is made of: through parentheses, `void`, comma operands and logical and `?:` branches. */
function leaves(e: ts.Expression, out: ts.Expression[]): void {
  if (ts.isParenthesizedExpression(e) || ts.isVoidExpression(e)) leaves(e.expression, out);
  else if (ts.isBinaryExpression(e) && BRANCHES.has(e.operatorToken.kind)) {
    leaves(e.left, out);
    leaves(e.right, out);
  } else if (ts.isConditionalExpression(e)) {
    leaves(e.whenTrue, out);
    leaves(e.whenFalse, out);
  } else out.push(e);
}

/** A leaf that floats: a promise not stored (assignment), not awaited and not chained by a call that owns its rejection. */
function floats(e: ts.Expression, checker: ts.TypeChecker): boolean {
  if (ts.isAwaitExpression(e) || handledChain(e)) return false;
  if (ts.isBinaryExpression(e) && ASSIGNMENT.has(e.operatorToken.kind)) return false;
  // `.then(f)` and `.finally(f)` pass the rejection on: judged as their receiver.
  if (ts.isCallExpression(e) && ts.isPropertyAccessExpression(e.expression)) {
    const name = e.expression.name.text;
    if ((name === "then" && e.arguments.length === 1) || name === "finally") {
      const receiver = e.expression.expression;
      if (isThenable(checker.getTypeAtLocation(receiver), checker)) return floats(receiver, checker);
    }
  }
  return isThenable(checker.getTypeAtLocation(e), checker);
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

/** The fix: `await ` before the statement's expression, in place of a leading `void `, parenthesised when it binds looser. */
function awaitEdits(e: ts.Expression, sf: ts.SourceFile): readonly Edit[] {
  const start = e.getStart(sf);
  if (ts.isVoidExpression(e)) return [{ start, end: e.expression.getStart(sf), text: "await " }];
  if (loose(e))
    return [
      { start, end: start, text: "await (" },
      { start: e.end, end: e.end, text: ")" },
    ];
  return [{ start, end: start, text: "await " }];
}

/** Whether a return type holds a promise, or is one nothing can judge (`any`, `unknown`, a type parameter). */
function keepsPromise(t: ts.Type, checker: ts.TypeChecker): boolean {
  if ((t.flags & (OPAQUE | ts.TypeFlags.TypeParameter)) !== 0) return true;
  if (t.isUnion()) return t.types.some((m) => keepsPromise(m, checker));
  return isThenable(t, checker);
}

/** Whether a function-typed expression returns a promise (an `async` function; an `async function*` returns none). */
function returnsPromise(e: ts.Expression, checker: ts.TypeChecker): boolean {
  if (
    (ts.isArrowFunction(e) || ts.isFunctionExpression(e)) &&
    e.modifiers?.some((m) => m.kind === ts.SyntaxKind.AsyncKeyword)
  )
    return !ts.isFunctionExpression(e) || e.asteriskToken === undefined;
  const sigs = checker.getTypeAtLocation(e).getCallSignatures();
  return sigs.length > 0 && sigs.every((s) => isThenable(checker.getReturnTypeOfSignature(s), checker));
}

/** Whether the type a callback meets is a function type every signature of which drops its return value's promise. */
function drops(e: ts.Expression, checker: ts.TypeChecker): boolean {
  const met = checker.getContextualType(e);
  if (met === undefined) return false;
  const target = checker.getNonNullableType(met);
  if ((target.flags & (OPAQUE | ts.TypeFlags.TypeParameter)) !== 0) return false;
  const members = target.isUnion() ? target.types : [target];
  const sigs = members.flatMap((m) => m.getCallSignatures());
  if (sigs.length === 0 || members.some((m) => m.getCallSignatures().length === 0)) return false;
  return sigs.every((s) => !keepsPromise(checker.getReturnTypeOfSignature(s), checker));
}

/** A function-valued expression worth asking the checker about: a function literal, a name or a property read. */
function callbackShaped(e: ts.Expression): boolean {
  return ts.isArrowFunction(e) || ts.isFunctionExpression(e) || ts.isIdentifier(e) || ts.isPropertyAccessExpression(e);
}

/**
 * E1456 (k.errors Floating promises): a promise as an expression statement's value (through parentheses, `void`, comma
 * operands and the branches of `?:`, `&&`, `||` and `??`) in a statement `skip` (E1453's) does not hold, and a function
 * returning a promise written as a call's argument, a JSX attribute's value or an object literal's property where the
 * function type it meets drops the promise. A statement directly in an `async` body carries the `await` fix.
 */
export function floatingPromises(sf: ts.SourceFile, checker: ts.TypeChecker, skip: ReadonlySet<number>): Floating[] {
  const out: Floating[] = [];
  const judgeCallback = (e: ts.Expression | undefined): void => {
    if (e === undefined || !callbackShaped(e)) return;
    if (returnsPromise(e, checker) && drops(e, checker)) out.push({ at: e.getStart(sf), message: DROPPED, fix: null });
  };
  const visit = (n: ts.Node): void => {
    if (ts.isExpressionStatement(n) && !skip.has(n.getStart(sf))) {
      const found: ts.Expression[] = [];
      leaves(n.expression, found);
      let fix = inAsyncBody(n) ? awaitEdits(n.expression, sf) : null;
      for (const leaf of found)
        if (floats(leaf, checker)) {
          out.push({ at: leaf.getStart(sf), message: STATEMENT, fix });
          fix = null;
        }
    } else if (ts.isCallExpression(n) || ts.isNewExpression(n)) {
      for (const a of n.arguments ?? []) judgeCallback(a);
    } else if (ts.isJsxAttribute(n)) {
      const init = n.initializer;
      if (init !== undefined && ts.isJsxExpression(init)) judgeCallback(init.expression);
    } else if (ts.isPropertyAssignment(n) && ts.isObjectLiteralExpression(n.parent)) {
      judgeCallback(n.initializer);
    } else if (ts.isShorthandPropertyAssignment(n)) {
      judgeCallback(n.name);
    }
    ts.forEachChild(n, visit);
  };
  visit(sf);
  return out;
}
