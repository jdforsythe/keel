// k.stored Reads "The use reads the place's outcome where that expression is: 1. awaited: the operand of `await`, the subject of `for await`; … 3. returned, by `return`, an arrow's expression body or `yield`, from a function whose written return type, if it has one, keeps it; 4. given where the type it meets keeps it: an argument, a spread argument or a JSX attribute's value (k.given); 5. moved to another place … 6. moved to a bound name: the subject of `for…of` or of a destructuring, one of whose names is itself a place; 7. the receiver of a method call given a function literal, when a parameter of that function takes the elements and has a read of position 1, 2, 4, 5 or 6 in its body".
// k.stored, opening "The rule reads syntax and types in one file, never what a run reaches."
// Laws the section states, as properties over the clauses' own forms (the clauses themselves are in stored-E1456-stores, stored-E1453-results and stored-least-set):
// - a refused store with one read added in any one reading position is accepted;
// - a verdict does not depend on what a place is called;
// - a verdict does not depend on the order of the statements after the declaration.
// Each refusal is a name with uses: k.stored Refusals' `promise stored, never awaited: await it, return it or give it to an owner` and `Result's failure not read: return r, or use r.error`.
// Seed 1337. The type pass is on. Fixtures are statements in an exported `async function f()` of `modules/m/a.ts`. `keep` is declared with a parameter typed as the collection, so the type the argument meets keeps it.
import fc from "fast-check";
import { describe, test } from "vitest";
import { CHECK_CASE_BOUND } from "./check-time.ts";
import { NOT_READ, R, SEED, STORED, TAKEN, expectDiags, expectNone, inFn, proj, want } from "./stored-support.ts";

const KEEP = `declare const keep: (xs: Iterable<Promise<void>>) => Promise<void>\ndeclare const keepR: (xs: readonly ${R}[]) => void\n`;

/** A refused store of promises: its statements, the text at the declared name, the expression that iterates its promises. */
const PROMISE_STORES: readonly (readonly [string, string, string])[] = [
  ["const NAME: Promise<void>[] = []\nNAME.push(save())\nuse(NAME.length)", "NAME: Promise<void>[]", "NAME"],
  ["const NAME = new Set<Promise<void>>()\nNAME.add(save())\nuse(NAME.size)", "NAME = new Set", "NAME"],
  [
    "const NAME = new Map<string, Promise<void>>()\nNAME.set('a', save())\nuse(NAME.size)",
    "NAME = new Map",
    "NAME.values()",
  ],
];
/** One read of `IT`, an expression that keeps the promises, in each reading position of k.stored Reads. */
const PROMISE_READS: readonly (readonly [string, string])[] = [
  ["1, awaited through `Promise.all`", "await Promise.all(IT)"],
  ["1, the subject of `for await`", "for await (const x of IT) use(x)"],
  ["3, returned", "return IT"],
  ["4, given where the parameter's type keeps it", "await keep(IT)"],
  ["4, a spread argument", "await Promise.all([...IT])"],
  ["5, moved to a place that is awaited", "const moved = IT\nawait Promise.all(moved)"],
  ["6, the subject of a `for…of` whose name is awaited", "for (const each of IT) await each"],
];
const RESULT_STORE = `const NAME: ${R}[] = []\nNAME.push(rr())\nuse(NAME.length)`;
const RESULT_READS: readonly (readonly [string, string])[] = [
  ["2, each `error` read in a `for…of`", "for (const r of NAME) if (!r.ok) use(r.error)"],
  ["3, returned", "return NAME"],
  ["4, given where the parameter's type keeps it", "keepR(NAME)"],
  ["5, moved to a place that is returned", "const moved = NAME\nreturn moved"],
  ["7, the receiver of a method whose callback reads `error`", "return NAME.map((r) => (r.ok ? null : r.error))"],
];
const named = (text: string, name: string): string => text.split("NAME").join(name);
const name = fc
  .stringMatching(/^[a-z]{3,8}$/)
  .filter((n) => !TAKEN.includes(n) && !["moved", "each", "keepR"].includes(n));

describe("k.stored Reads: the laws of a place and its reads", () => {
  test(
    "for any refused store of promises and any one reading position, the store alone is one E1456 at its declared name and the store with that one read added is none",
    () => {
      fc.assert(
        fc.property(
          fc.constantFrom(...PROMISE_STORES),
          fc.constantFrom(...PROMISE_READS),
          ([store, at, it], [pos, read]) => {
            const refused = named(store, "ps");
            expectDiags(proj(inFn(refused, KEEP)), [want("E1456", named(at, "ps"), STORED)], refused);
            const accepted = `${refused}\n${read.split("IT").join(named(it, "ps"))}`;
            expectNone(proj(inFn(accepted, KEEP)), `position ${pos}: ${accepted}`);
          },
        ),
        { seed: SEED, numRuns: 12 },
      );
    },
    CHECK_CASE_BOUND,
  );

  test(
    "for any one reading position, a refused store of `Result`s is one E1453 at its declared name and with that one read added is none",
    () => {
      fc.assert(
        fc.property(fc.constantFrom(...RESULT_READS), ([pos, read]) => {
          const refused = named(RESULT_STORE, "rs");
          expectDiags(proj(inFn(refused, KEEP)), [want("E1453", `rs: ${R}[]`, NOT_READ)], refused);
          expectNone(proj(inFn(`${refused}\n${named(read, "rs")}`, KEEP)), `position ${pos}`);
        }),
        { seed: SEED, numRuns: 5 },
      );
    },
    CHECK_CASE_BOUND,
  );

  test(
    "for any generated name of the place, a refused store is refused at that name and an accepted one accepted: renaming a place never changes a verdict",
    () => {
      fc.assert(
        fc.property(
          name,
          fc.constantFrom(...PROMISE_STORES),
          fc.constantFrom(...PROMISE_READS),
          (n, [store, at, it], [, read]) => {
            const refused = named(store, n);
            expectDiags(proj(inFn(refused, KEEP)), [want("E1456", named(at, n), STORED)], refused);
            expectNone(proj(inFn(`${refused}\n${read.split("IT").join(named(it, n))}`, KEEP)), `${n}: ${read}`);
          },
        ),
        { seed: SEED, numRuns: 10 },
      );
    },
    CHECK_CASE_BOUND,
  );

  test(
    "for any generated order of the statements after the declaration, a store read only through `.length` and `typeof` is one E1456 at its name, and with `await Promise.all(ps)` among them none: no verdict follows the order statements run in",
    () => {
      const AFTER = ["ps.push(save())", "use(ps.length)", "use(typeof ps)", "ps.push(save())"];
      fc.assert(
        fc.property(
          fc.shuffledSubarray(AFTER, { minLength: AFTER.length }),
          fc.nat({ max: AFTER.length }),
          (order, slot) => {
            const decl = "const ps: Promise<void>[] = []";
            expectDiags(
              proj(inFn([decl, ...order].join("\n"))),
              [want("E1456", "ps: Promise<void>[]", STORED)],
              order.join("; "),
            );
            const withRead = [...order.slice(0, slot), "await Promise.all(ps)", ...order.slice(slot)];
            expectNone(proj(inFn([decl, ...withRead].join("\n"))), withRead.join("; "));
          },
        ),
        { seed: SEED, numRuns: 8 },
      );
    },
    CHECK_CASE_BOUND,
  );
});
