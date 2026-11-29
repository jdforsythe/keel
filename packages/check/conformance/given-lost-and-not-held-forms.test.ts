// k.given Lost "So is a value that still keeps a `Result` where an expression statement ends, bare or awaited (`await Promise.all(items.map((i) => saveItem(i)))`, `[rr()]`, `gen().next()`, a comma's operand), and a call there whose result, awaited or not, is an object type with a property whose type is direct and keeps a `Result`: E1453 at the expression, the discarded message."
// k.given Not held "a carrier a getter makes (`get r() { return rr() }`): a property read is a use of what holds it, never a value made there."
// k.given Not held "a parameter a function hands only to itself, or two functions only to each other;"
// These forms are stated in the section's prose and in no Conformance bullet, so no `// Spec:` citation is written; the bullet `function loop(p: Promise<void>): void { loop(p) }` is held in stored-not-held.test.ts.
// The type pass is on. Fixtures are source text of `modules/m/a.ts` after the declarations of stored-support.ts; `R` is k.given clause 2's `Result`, a local alias.
// Reading: a generator's `next()` result is `IteratorResult<R, void>`, an object whose `value` keeps the `Result`: the Lost sentence names `gen().next()` as one such statement. A getter read only through `ok` is the Not held form: the read is a use of `g`, an object other code made.
import { describe, test } from "vitest";
import { CHECK_CASE_BOUND } from "./check-time.ts";
import { DISCARDED, R, expectDiags, expectNone, inFn, proj, top, want } from "./stored-support.ts";

const ALIAS = `type R = ${R}\n`;

describe("k.given Lost: a statement that still keeps a `Result`", () => {
  test(
    `\`gen().next()\` as a statement, \`gen\` typed \`() => Generator<R, void, unknown>\`, is one E1453 at \`gen\`, message \`${DISCARDED}\``,
    () => {
      const head = `${ALIAS}declare const gen: () => Generator<R, void, unknown>\n`;
      expectDiags(proj(inFn("gen().next()", head)), [want("E1453", "gen().next()", DISCARDED)]);
    },
    CHECK_CASE_BOUND,
  );
});

describe("k.given Not held: what check does not judge", () => {
  test(
    "a getter's carrier: `class G { get r() { return rr() } }` with `const g = new G()` and `if (g.r.ok) use(1)` is no E1453",
    () => {
      expectNone(proj(inFn("const g = new G()\nif (g.r.ok) use(1)", `${ALIAS}class G { get r() { return rr() } }\n`)));
    },
    CHECK_CASE_BOUND,
  );

  test(
    "a parameter handed on in a self-call: `function drop(r: R, n: number): void { if (n > 0) drop(r, n - 1) }` is no E1453",
    () => {
      expectNone(proj(top("export function drop(r: R, n: number): void { if (n > 0) drop(r, n - 1) }", ALIAS)));
    },
    CHECK_CASE_BOUND,
  );
});
