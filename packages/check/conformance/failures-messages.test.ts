// Spec: k.failures, clause "The messages of E1452 at a `try`/`catch` (each promise form has its own, k.errors Rules), of E1453 at an expression statement or an unread binding, and of E1453 at a `Result` whose failure nothing reads are `catch in app code: cleanup is try/finally, an expected failure is attempt(fn, expect)`, `Result discarded: narrow on r.ok and handle r.error` and `Result's failure not read: return r, or use r.error`."
// Seed 1337 (the property below). The type pass is on. Fixtures are source text in `modules/m/a.ts`.
// k.errors, Rules "E1452 a catch in any form. `try`/`catch`: `catch in app code: cleanup is try/finally, an expected failure is attempt(fn, expect)`. `.catch()`, a `.then()` given a second argument (`.then(f, g)`), `Promise.allSettled` and `Promise.any`: `<form> in app code: await it; an expected failure is attempt(fn, expect)`." So the generated catches are `try`/`catch` forms.
// The returned form (`Result returned where it is dropped`, a callback returning a `Result` where the type drops it) is asserted in failures-E1453-result-dropped.test.ts.
import fc from "fast-check";
import { describe, expect, test } from "vitest";
import { CHECK_CASE_BOUND } from "./check-time.ts";
import { SEED, diagsOf, file, inAsync, manifest, of } from "./failures-support.ts";

const E1452 = "catch in app code: cleanup is try/finally, an expected failure is attempt(fn, expect)";
const E1453 = "Result discarded: narrow on r.ok and handle r.error";
const E1453_UNREAD = "Result's failure not read: return r, or use r.error";
const run = (source: string) => diagsOf([manifest(), file("modules/m/a.ts", source)]);

describe("k.failures: the messages of E1452 and of E1453 at a statement, an unread binding or a failure nothing reads", () => {
  test(
    "the messages of E1452 at a `try`/`catch`, and of E1453 at an expression statement or an unread binding, are `catch in app code: cleanup is try/finally, an expected failure is attempt(fn, expect)` and `Result discarded: narrow on r.ok and handle r.error`",
    () => {
      const e1452 = of(run(inAsync("try { await save() } catch (e) { use(e) }")), "E1452");
      expect(e1452).toHaveLength(1);
      expect(e1452[0]?.message).toBe(E1452);
      const e1453 = of(run(inAsync("await load()")), "E1453");
      expect(e1453).toHaveLength(1);
      expect(e1453[0]?.message).toBe(E1453);
      const unread = of(run(inAsync("const r = load()")), "E1453");
      expect(unread).toHaveLength(1);
      expect(unread[0]?.message).toBe(E1453);
      const notRead = of(run(inAsync("const r = await load(); if (!r.ok) return")), "E1453");
      expect(notRead).toHaveLength(1);
      expect(notRead[0]?.message).toBe(E1453_UNREAD);
    },
    CHECK_CASE_BOUND,
  );

  test(
    "for any generated form of a catch, E1452's message is the one the clause gives, and for any generated form of a discarded `Result`, E1453's",
    () => {
      fc.assert(
        fc.property(
          fc.constantFrom(
            "try { await save() } catch (e) { use(e) }",
            "try { await save() } catch { }",
            "try { use(1) } catch (e) { use(e); throw e }",
            "try { await save() } catch (e) { report(e) } finally { use(1) }",
          ),
          fc.constantFrom("await load()", "const r = await load()", "load()", "const r = load()"),
          (caught, dropped) => {
            const a = of(run(inAsync(caught)), "E1452");
            expect(a.length, caught).toBeGreaterThanOrEqual(1);
            for (const d of a) expect(d.message, caught).toBe(E1452);
            const b = of(run(inAsync(dropped)), "E1453");
            expect(b.length, dropped).toBeGreaterThanOrEqual(1);
            for (const d of b) expect(d.message, dropped).toBe(E1453);
          },
        ),
        { seed: SEED, numRuns: 16 },
      );
    },
    CHECK_CASE_BOUND,
  );
});
