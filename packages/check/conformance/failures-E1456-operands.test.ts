// Spec: k.floating, clause "`!save()` and `typeof save()` as statements, and `let p: unknown = save()` with `p` never read, are one E1456 each."
// k.given Lost "A value that initializes or is assigned to a name or property whose written type keeps none (`let p: unknown = save()`) is refused at the value as an argument is, the name is no place and a later `await p` reads nothing: `promise stored where its type is lost: await it, or type the name as a promise`".
// k.stored Refusals "A name with no use at all: `promise not awaited, returned or passed on`": a binding written `Promise<void>` keeps the promise, so it is a place and is refused at its name.
// Seed 1337 (the property below). The type pass is on. Fixtures are source text in `modules/m/a.server.ts`; `save` is declared as the clause types it.
// ASSUMPTION (spec silent): `use(!save())` and `use(typeof save())` are read from Floating promises rule 6, "a call whose type is or includes a promise ... used as the operand of `!` or `typeof`", and are one E1456 each with its message.
import fc from "fast-check";
import { describe, expect, test } from "vitest";
import { CHECK_CASE_BOUND } from "./check-time.ts";
import { HEAD, MSG, PATH, SEED, at, diagsOf, file, inAsync, manifest, of } from "./failures-support.ts";

const TESTED = "promise tested, not awaited: const p = f(); if (p) await p";
const STORED_LOST = "promise stored where its type is lost: await it, or type the name as a promise";
const e1456 = (source: string) => of(diagsOf([manifest(), file(PATH, source)]), "E1456");
/** The line and column of `needle` after the declarations of `HEAD`. */
const after = (source: string, needle: string) => at(source, needle, HEAD.split("\n").length);

describe("k.failures Floating promises: the operands of `!` and `typeof`, and a declared `unknown`", () => {
  test(
    "`!save()` and `typeof save()` as statements are one E1456 each, message `promise tested, not awaited: const p = f(); if (p) await p`",
    () => {
      for (const stmt of ["!save()", "typeof save()"]) {
        const d = e1456(inAsync(stmt));
        expect(d, stmt).toHaveLength(1);
        expect(d[0]?.message, stmt).toBe(TESTED);
      }
    },
    CHECK_CASE_BOUND,
  );

  test(
    `\`let p: unknown = save()\` with \`p\` never read is one E1456 at the value, message \`${STORED_LOST}\``,
    () => {
      const source = inAsync("let p: unknown = save()");
      const d = e1456(source);
      expect(d).toHaveLength(1);
      expect(d[0]?.message).toBe(STORED_LOST);
      expect({ line: d[0]?.line, col: d[0]?.col }).toEqual(after(source, "save()"));
    },
    CHECK_CASE_BOUND,
  );

  test(
    `\`let p: unknown = save()\` followed by \`await p\` is still one E1456 at the value, message \`${STORED_LOST}\`: the name is no place and the \`await\` reads nothing`,
    () => {
      const source = inAsync("let p: unknown = save()\n  await p");
      const d = e1456(source);
      expect(d).toHaveLength(1);
      expect(d[0]?.message).toBe(STORED_LOST);
      expect({ line: d[0]?.line, col: d[0]?.col }).toEqual(after(source, "save()"));
    },
    CHECK_CASE_BOUND,
  );

  test(
    "for any generated written type that keeps no promise, a binding initialised with `save()` is one E1456 at the value with the stored-where-lost message, read or not; a binding written `Promise<void>` never read is one at its name with the statement's message, and awaited none",
    () => {
      fc.assert(
        fc.property(
          fc.constantFrom("unknown", "object", "{} | undefined", "Promise<void>"),
          fc.boolean(),
          (t, awaited) => {
            const source = inAsync(`let p: ${t} = save()${awaited ? "\n  await p" : ""}`);
            const d = e1456(source);
            if (t === "Promise<void>") {
              if (awaited) expect(d, `${t} awaited`).toEqual([]);
              else {
                expect(d, t).toHaveLength(1);
                expect(d[0]?.message, t).toBe(MSG);
                expect({ line: d[0]?.line, col: d[0]?.col }, t).toEqual(after(source, "p:"));
              }
              return;
            }
            expect(d, `${t} awaited ${awaited}`).toHaveLength(1);
            expect(d[0]?.message, t).toBe(STORED_LOST);
            expect({ line: d[0]?.line, col: d[0]?.col }, t).toEqual(after(source, "save()"));
          },
        ),
        { seed: SEED, numRuns: 8 },
      );
    },
    CHECK_CASE_BOUND,
  );

  test(
    "the operand of `!` and of `typeof` inside a call's argument is one E1456 each, and `await save()` under `!` is none",
    () => {
      for (const stmt of ["use(!save())", "use(typeof save())"]) {
        const d = e1456(inAsync(stmt));
        expect(d, stmt).toHaveLength(1);
        expect(d[0]?.message, stmt).toBe(TESTED);
      }
      expect(e1456(inAsync("use(!(await save()))")), "awaited").toEqual([]);
    },
    CHECK_CASE_BOUND,
  );
});
