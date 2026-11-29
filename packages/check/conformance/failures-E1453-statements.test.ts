// Spec: k.failures, clause "In `async function f()` with `R` k.stored's `Result`, `rr` and `prr` its makers, `saveItem` typed `(n: number) => Promise<R>` and `items` a `number[]`: the statements `await Promise.all(items.map((i) => saveItem(i)))` and `await Promise.all([save(), prr()])` are one E1453 each at `await`, `[rr()]` one at `[`, and `mk()`, `mk` typed `() => { id: number; r: R }`, one at `mk`, message `Result discarded: narrow on r.ok and handle r.error`; `const rs = await Promise.all(items.map((i) => saveItem(i)))` followed by `for (const r of rs) if (!r.ok) return r` is none; `const [a] = await Promise.all([prr(), prr()])` followed by `if (!a.ok) return a` is one E1453 at `await`."
// k.given Lost "So is a value that still keeps a `Result` where an expression statement ends, bare or awaited (`await Promise.all(items.map((i) => saveItem(i)))`, `[rr()]`, `gen().next()`, a comma's operand), and a call there whose result, awaited or not, is an object type with a property whose type is direct and keeps a `Result`: E1453 at the expression, the discarded message."
// k.given Lost "A pattern that takes a tuple and binds no name for a member that keeps the carrier reads nothing (`const [a] = await Promise.all([load(), load()])`)."
// Seed 1337 (the properties below). The type pass is on. Fixtures are statements of an exported `async function f()` in `modules/m/a.ts` after the declarations of stored-support.ts.
// Reading: "the message" of the clause's last sentence is not stated for the tuple pattern, so only code and position are asserted there.
// Reading of the law (item: any nesting of awaited combinators): a combinator is `Promise.all` over an array literal or over `items.map((i) => saveItem(i))`; a statement `await E` ends with every `Result` unread; binding `const v = await E` and reading the `error` of every `Result` in `v` (element reads, a `for…of` over each mapped array) reads them all.
import fc from "fast-check";
import { describe, test } from "vitest";
import { CHECK_CASE_BOUND } from "./check-time.ts";
import { DISCARDED, R, SEED, expectDiags, expectNone, inFn, proj, want } from "./stored-support.ts";

const DECLS = `type R = ${R}
declare const saveItem: (n: number) => Promise<R>
declare const items: number[]
declare const mk: () => { id: number; r: R }
`;
const f = (body: string): string => inFn(body, DECLS);

describe("k.failures: a value that still keeps a `Result` where a statement ends is discarded", () => {
  test(
    `\`await Promise.all(items.map((i) => saveItem(i)))\` as a statement is one E1453 at \`await\`, message \`${DISCARDED}\``,
    () => {
      expectDiags(proj(f("await Promise.all(items.map((i) => saveItem(i)))")), [
        want("E1453", "await Promise.all(items.map", DISCARDED),
      ]);
    },
    CHECK_CASE_BOUND,
  );

  test(
    `\`await Promise.all([save(), prr()])\` as a statement is one E1453 at \`await\`, message \`${DISCARDED}\``,
    () => {
      expectDiags(proj(f("await Promise.all([save(), prr()])")), [
        want("E1453", "await Promise.all([save(), prr()])", DISCARDED),
      ]);
    },
    CHECK_CASE_BOUND,
  );

  test(
    `\`[rr()]\` as a statement is one E1453 at \`[\`, message \`${DISCARDED}\``,
    () => {
      expectDiags(proj(f("[rr()]")), [want("E1453", "[rr()]", DISCARDED)]);
    },
    CHECK_CASE_BOUND,
  );

  test(
    `\`mk()\` as a statement, \`mk\` typed \`() => { id: number; r: R }\`, is one E1453 at \`mk\`, message \`${DISCARDED}\``,
    () => {
      expectDiags(proj(f("mk()")), [want("E1453", "mk()", DISCARDED)]);
    },
    CHECK_CASE_BOUND,
  );

  test(
    "`const rs = await Promise.all(items.map((i) => saveItem(i)))` followed by `for (const r of rs) if (!r.ok) return r` is none",
    () => {
      expectNone(
        proj(f("const rs = await Promise.all(items.map((i) => saveItem(i)))\nfor (const r of rs) if (!r.ok) return r")),
      );
    },
    CHECK_CASE_BOUND,
  );

  test(
    "`const [a] = await Promise.all([prr(), prr()])` followed by `if (!a.ok) return a` is one E1453 at `await`",
    () => {
      expectDiags(proj(f("const [a] = await Promise.all([prr(), prr()])\nif (!a.ok) return a")), [
        want("E1453", "await Promise.all([prr(), prr()])"),
      ]);
    },
    CHECK_CASE_BOUND,
  );
});

/** A nesting of awaited combinators over `Result`s. */
type Tree = { kind: "one" } | { kind: "many" } | { kind: "all"; of: readonly Tree[] };
const tree: fc.Arbitrary<Tree> = fc.letrec<{ t: Tree }>((tie) => ({
  t: fc.oneof(
    { depthSize: "small", withCrossShrink: true },
    fc.constant<Tree>({ kind: "one" }),
    fc.constant<Tree>({ kind: "many" }),
    fc.array(tie("t"), { minLength: 1, maxLength: 3 }).map((of): Tree => ({ kind: "all", of })),
  ),
})).t;
const exprOf = (t: Tree): string =>
  t.kind === "one"
    ? "prr()"
    : t.kind === "many"
      ? "Promise.all(items.map((i) => saveItem(i)))"
      : `Promise.all([${t.of.map(exprOf).join(", ")}])`;
/** Statements that read the `error` of every `Result` the awaited value of `t` holds at `x`. */
const readerOf = (t: Tree, x: string): string[] =>
  t.kind === "one"
    ? [`if (!${x}.ok) use(${x}.error)`]
    : t.kind === "many"
      ? [`for (const r of ${x}) if (!r.ok) use(r.error)`]
      : t.of.flatMap((c, i) => readerOf(c, `${x}[${i}]`));

describe("k.failures: the law over nestings of awaited combinators", () => {
  test(
    "for any nesting of awaited combinators over a collection of `Result`s, the statement `await E` is one E1453 at `await` with the discarded message, and `const v = await E` followed by a read of every `Result`'s `error` is none",
    () => {
      fc.assert(
        fc.property(tree, (t) => {
          const e = exprOf(t);
          expectDiags(proj(f(`await ${e}`)), [want("E1453", `await ${e}`, DISCARDED)], `await ${e}`);
          const read = [`const v = await ${e}`, ...readerOf(t, "v")].join("\n");
          expectNone(proj(f(read)), read);
        }),
        { seed: SEED, numRuns: 8 },
      );
    },
    CHECK_CASE_BOUND,
  );
});
