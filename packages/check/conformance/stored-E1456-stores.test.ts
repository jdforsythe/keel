// Spec: k.stored, clause "In `modules/m/a.ts`, with `save` typed `() => Promise<void>`, `use` typed `(n: unknown) => void` and `el` an `HTMLElement`, each of these is one E1456 at the named name, message `promise stored, never awaited: await it, return it or give it to an owner`, when followed by nothing but the statements shown: `const ps: Promise<void>[] = []` with `ps.push(save())` and `use(ps.length)`, at `ps`; `const s = new Set<Promise<void>>()` with `s.add(save())` and `use(s.size)`, at `s`; `const m = new Map<string, Promise<void>>()` with `m.set('a', save())` and `use(m.size)`, at `m`; `const o: { p?: Promise<void> } = {}` with `o.p = save()` and `use(o)`, at `o`; `const k = new Map<Promise<void>, true>()` with `k.set(save(), true)`, at `k`; `const g = signal<Promise<void> | null>(null)` with `g.set(save())`, at `g`."
// Spec: k.stored, clause "There, `let last: Promise<void> | undefined` with `last = save()` and `use(typeof last)` is one E1456 at `last`, message `promise tested, not awaited: const p = f(); if (p) await p`; with no use of `last` after the assignment, one E1456 at `last`, message `promise not awaited, returned or passed on`."
// Spec: k.stored, clause "`const p = save() as unknown` followed by `use(p)` is one E1456 at `p`; `const cfg = { writes: new Map<string, Promise<void>>() }` followed by `return cfg` is none, and followed by `cfg.writes.set('a', save())` and `use(cfg.writes.size)` one at `cfg`."
// k.stored Places "a place this code never stores into is not reported: nothing can be dropped"; Refusals "A name or field with uses: `promise stored, never awaited: await it, return it or give it to an owner`".
// k.stored Reads "Every other position reads nothing: `.length`, `.size`, `typeof`, `!`, a comparison, a condition, a template, a statement, the receiver of `push`, `set` or `add`, an argument whose parameter is `unknown` or `any`".
// Seed 1337 (the property below). The type pass is on. Each fixture is the clause's statements in an exported `async function f()` of `modules/m/a.ts`, after the declarations of stored-support.ts; `signal` is `@keel/reactive`'s.
// A position is the first character of the name where it is declared (k.stored Refusals); the whole list of E1456 and E1453 is asserted, so "one" is one and no other.
import fc from "fast-check";
import { describe, test } from "vitest";
import { CHECK_CASE_BOUND } from "./check-time.ts";
import {
  SEED,
  SIGNAL,
  STATEMENT,
  STORED,
  TESTED,
  expectDiags,
  expectNone,
  inFn,
  proj,
  want,
} from "./stored-support.ts";

/** The declaration, the store, the non-read that follows, the text at the declared name. */
const STORES: readonly (readonly [string, string, string])[] = [
  ["const ps: Promise<void>[] = []\nps.push(save())\nuse(ps.length)", "ps: Promise<void>[]", ""],
  ["const s = new Set<Promise<void>>()\ns.add(save())\nuse(s.size)", "s = new Set", ""],
  ["const m = new Map<string, Promise<void>>()\nm.set('a', save())\nuse(m.size)", "m = new Map", ""],
  ["const o: { p?: Promise<void> } = {}\no.p = save()\nuse(o)", "o: { p?", ""],
  ["const k = new Map<Promise<void>, true>()\nk.set(save(), true)", "k = new Map", ""],
  ["const g = signal<Promise<void> | null>(null)\ng.set(save())", "g = signal", SIGNAL],
];

describe("k.stored: a promise stored where nothing reads its outcome", () => {
  for (const [body, name, head] of STORES) {
    test(
      `\`${body.split("\n").join("`, `")}\` is one E1456 at the declared name, message \`${STORED}\``,
      () => {
        expectDiags(proj(inFn(body, head)), [want("E1456", name, STORED)]);
      },
      CHECK_CASE_BOUND,
    );
  }

  test(
    "`let last: Promise<void> | undefined` with `last = save()` and `use(typeof last)` is one E1456 at `last`, message `promise tested, not awaited: const p = f(); if (p) await p`",
    () => {
      const body = "let last: Promise<void> | undefined\nlast = save()\nuse(typeof last)";
      expectDiags(proj(inFn(body)), [want("E1456", "last: Promise", TESTED)]);
    },
    CHECK_CASE_BOUND,
  );

  test(
    "with no use of `last` after the assignment, one E1456 at `last`, message `promise not awaited, returned or passed on`",
    () => {
      const body = "let last: Promise<void> | undefined\nlast = save()";
      expectDiags(proj(inFn(body)), [want("E1456", "last: Promise", STATEMENT)]);
    },
    CHECK_CASE_BOUND,
  );

  test(
    `\`const p = save() as unknown\` followed by \`use(p)\` is one E1456 at \`p\`, message \`${STORED}\``,
    () => {
      expectDiags(proj(inFn("const p = save() as unknown\nuse(p)")), [want("E1456", "p = save()", STORED)]);
    },
    CHECK_CASE_BOUND,
  );

  test(
    "`const cfg = { writes: new Map<string, Promise<void>>() }` followed by `return cfg` is none",
    () => {
      expectNone(proj(inFn("const cfg = { writes: new Map<string, Promise<void>>() }\nreturn cfg")));
    },
    CHECK_CASE_BOUND,
  );

  test(
    `\`const cfg = { writes: new Map<string, Promise<void>>() }\` followed by \`cfg.writes.set('a', save())\` and \`use(cfg.writes.size)\` is one E1456 at \`cfg\`, message \`${STORED}\``,
    () => {
      const body =
        "const cfg = { writes: new Map<string, Promise<void>>() }\ncfg.writes.set('a', save())\nuse(cfg.writes.size)";
      expectDiags(proj(inFn(body)), [want("E1456", "cfg = {", STORED)]);
    },
    CHECK_CASE_BOUND,
  );

  test(
    "k.stored Places, a place this code never stores into is not reported: `const cfg = { writes: new Map<string, Promise<void>>() }` followed by `use(cfg.writes.size)` alone is none",
    () => {
      expectNone(proj(inFn("const cfg = { writes: new Map<string, Promise<void>>() }\nuse(cfg.writes.size)")));
    },
    CHECK_CASE_BOUND,
  );

  test(
    "for any generated number of stores and any generated set of uses that read nothing (`.length`, `typeof`, `!`, a comparison, a condition, a template, an argument typed `unknown`), the array is one E1456 at its declared name, message `promise stored, never awaited: await it, return it or give it to an owner`, and one `await Promise.all(ps)` after them makes it none",
    () => {
      const NON_READS = [
        "use(ps.length)",
        "use(typeof ps)",
        "use(!ps)",
        "use(ps === undefined)",
        "if (ps) use(1)",
        "use(`n ${ps.length}`)",
        "use(ps)",
      ];
      fc.assert(
        fc.property(fc.integer({ min: 1, max: 3 }), fc.subarray(NON_READS, { minLength: 1 }), (stores, uses) => {
          const body = [
            "const ps: Promise<void>[] = []",
            ...Array.from({ length: stores }, () => "ps.push(save())"),
            ...uses,
          ].join("\n");
          expectDiags(proj(inFn(body)), [want("E1456", "ps: Promise<void>[]", STORED)], body);
          expectNone(proj(inFn(`${body}\nawait Promise.all(ps)`)), body);
        }),
        { seed: SEED, numRuns: 8 },
      );
    },
    CHECK_CASE_BOUND,
  );
});
