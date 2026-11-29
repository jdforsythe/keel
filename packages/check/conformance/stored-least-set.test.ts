// Spec: k.stored, clause "`let ps: Promise<void>[] = [save()]` with `ps = ps.filter(alive)` is one E1456 at `ps`; `let p = save()` with `p = p`, one at `p`; `let a = save()` and `let b = save()` with `b = a` and `a = b`, one at each of `a` and `b`; `const p = save()` with `const q = p` and no use of `q`, one E1456 at `q` and none at `p`."
// Spec: k.stored, clause "With `ps` a `Promise<void>[]` and `m` a `Map<string, Promise<void>>`, each a `const` given one promise: `const { length } = ps` with `use(length)`, `const [] = ps`, and `for (const [k] of m) use(k)` are one E1456 each, at `ps`, `ps` and `m`; `for (const [, p] of m) await p` and `const [first] = ps` with `await first` are none."
// k.stored Least set "The places with a read are the least set such that a place is in it when one use stands in position 1 to 4 or 7, or a use moves it (5, 6) to a place in it. A move in a cycle reads nothing".
// k.stored Refusals "Of the places with no read, one that a move leads from is not reported: the diagnostic is where the moves end, at each place of a cycle among them."
// Seed 1337 (the properties below). The type pass is on. Each fixture is the clause's statements in an exported `async function f()` of `modules/m/a.ts`.
// Each message is k.stored Refusals': a name with uses (a move, a member call) `promise stored, never awaited: await it, return it or give it to an owner`, a name with no use at all `promise not awaited, returned or passed on`, a promise name only tested k.floating 6's.
// "Given one promise" is `[save()]` as the array's initializer and `m.set('a', save())` after the map's declaration; a fixture declares only the collection its sentence names.
import fc from "fast-check";
import { describe, test } from "vitest";
import { CHECK_CASE_BOUND } from "./check-time.ts";
import { SEED, STATEMENT, STORED, TESTED, expectDiags, expectNone, inFn, proj, want } from "./stored-support.ts";

const PS = "const ps: Promise<void>[] = [save()]";
const M = "const m = new Map<string, Promise<void>>()\nm.set('a', save())";

describe("k.stored Least set: a move reads only when the receiving place has a read", () => {
  test(
    "`let ps: Promise<void>[] = [save()]` with `ps = ps.filter(alive)` is one E1456 at `ps`",
    () => {
      expectDiags(proj(inFn("let ps: Promise<void>[] = [save()]\nps = ps.filter(alive)")), [
        want("E1456", "ps: Promise<void>[]", STORED),
      ]);
    },
    CHECK_CASE_BOUND,
  );

  test(
    "`let p = save()` with `p = p`, one at `p`",
    () => {
      expectDiags(proj(inFn("let p = save()\np = p")), [want("E1456", "p = save()", STORED)]);
    },
    CHECK_CASE_BOUND,
  );

  test(
    "`let a = save()` and `let b = save()` with `b = a` and `a = b`, one at each of `a` and `b`",
    () => {
      expectDiags(proj(inFn("let a = save()\nlet b = save()\nb = a\na = b")), [
        want("E1456", "a = save()", STORED),
        want("E1456", "b = save()", STORED),
      ]);
    },
    CHECK_CASE_BOUND,
  );

  test(
    "`const p = save()` with `const q = p` and no use of `q`, one E1456 at `q` and none at `p`",
    () => {
      expectDiags(proj(inFn("const p = save()\nconst q = p")), [want("E1456", "q = p", STATEMENT)]);
    },
    CHECK_CASE_BOUND,
  );

  test(
    "for any generated length, a cycle of moves reads nothing: one E1456 at each place of the cycle",
    () => {
      fc.assert(
        fc.property(fc.integer({ min: 1, max: 5 }), (n) => {
          const names = Array.from({ length: n }, (_, i) => `c${i}`);
          const body = [
            ...names.map((c) => `let ${c} = save()`),
            ...names.map((c, i) => `${names[(i + 1) % n] ?? c} = ${c}`),
          ].join("\n");
          expectDiags(
            proj(inFn(body)),
            names.map((c) => want("E1456", `${c} = save()`, STORED)),
            body,
          );
        }),
        { seed: SEED, numRuns: 5 },
      );
    },
    CHECK_CASE_BOUND,
  );

  test(
    "for any generated number of moves between places, a store that ends unread is one E1456 where the moves end, with the message of how that place is used (none, only tested, given to `unknown`), and none at a place a move leads from, and the last place awaited makes every one none",
    () => {
      fc.assert(
        fc.property(fc.integer({ min: 1, max: 5 }), fc.constantFrom("", "use(typeof LAST)", "use(LAST)"), (n, tail) => {
          const last = `p${n}`;
          const moves = Array.from({ length: n }, (_, i) => `const p${i + 1} = p${i}`);
          const body = ["const p0 = save()", ...moves, tail.replace("LAST", last)].filter((l) => l !== "").join("\n");
          const message = tail === "" ? STATEMENT : tail.startsWith("use(typeof") ? TESTED : STORED;
          expectDiags(proj(inFn(body)), [want("E1456", `${last} = p${n - 1}`, message)], body);
          expectNone(proj(inFn(`${body}\nawait ${last}`)), body);
        }),
        { seed: SEED, numRuns: 8 },
      );
    },
    CHECK_CASE_BOUND,
  );
});

describe("k.stored Reads 6: a destructuring or a `for…of` reads only when a name it binds is itself a place", () => {
  test(
    "`const { length } = ps` with `use(length)` is one E1456 at `ps`",
    () => {
      expectDiags(proj(inFn(`${PS}\nconst { length } = ps\nuse(length)`)), [
        want("E1456", "ps: Promise<void>[]", STORED),
      ]);
    },
    CHECK_CASE_BOUND,
  );

  test(
    "`const [] = ps` is one E1456 at `ps`",
    () => {
      expectDiags(proj(inFn(`${PS}\nconst [] = ps`)), [want("E1456", "ps: Promise<void>[]", STORED)]);
    },
    CHECK_CASE_BOUND,
  );

  test(
    "`for (const [k] of m) use(k)` is one E1456 at `m`",
    () => {
      expectDiags(proj(inFn(`${M}\nfor (const [k] of m) use(k)`)), [want("E1456", "m = new Map", STORED)]);
    },
    CHECK_CASE_BOUND,
  );

  test(
    "`for (const [, p] of m) await p` and `const [first] = ps` with `await first` are none",
    () => {
      expectNone(proj(inFn(`${M}\nfor (const [, p] of m) await p`)), "for…of");
      expectNone(proj(inFn(`${PS}\nconst [first] = ps\nawait first`)), "destructuring");
    },
    CHECK_CASE_BOUND,
  );
});
