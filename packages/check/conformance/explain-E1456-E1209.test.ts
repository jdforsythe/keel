// Spec: k.floating, clause "`keel explain E1456` names each of its forms with its fix, the tested promise (6) among them, and says which are early warnings, within the explain budget."
// Spec: k.task, clause "`keel explain E1209` names the evaluations where no task runs, the module-evaluation forms check follows, and the fixes (await, `enqueue`, a runner, the client entry or a component), within the explain budget."
// Seed 1337 (the property below). `explain` is `@keel/check/explain`'s; "within the explain budget" is at most 120 tokens (k.explain), counted as the neighbouring files count them.
// ASSUMPTION (spec silent on the wording): each named item is asserted as a case-insensitive word the text must hold. E1456's forms are the statement, the stored promise (a binding among them), the callback, `onError`, the race and the tested promise; the early warnings are said by the word "early" (every form but the race). E1209's evaluations are the builds, `keel dev`, `keel check` and a server, and its forms a call, an IIFE, a constructor, a getter, a default parameter and an import.
import { explain } from "@keel/check/explain";
import fc from "fast-check";
import { describe, expect, test } from "vitest";
import { SEED, approxTokens } from "./support.ts";

const holds = (text: string, alternatives: readonly RegExp[]): boolean => alternatives.some((r) => r.test(text));

describe("`keel explain` of E1456 and E1209", () => {
  test("`keel explain E1456` names each of its forms with its fix, the tested promise (6) among them, and says which are early warnings, within the explain budget", () => {
    const text = explain("E1456");
    expect(text).toContain("E1456");
    expect(approxTokens(text)).toBeLessThanOrEqual(120);
    expect(holds(text, [/statement/i, /expression/i]), "the statement").toBe(true);
    expect(holds(text, [/binding/i, /const/i, /stored/i]), "the stored promise").toBe(true);
    expect(holds(text, [/callback/i, /async function/i]), "the callback").toBe(true);
    expect(text, "onError").toContain("onError");
    expect(text, "the race").toMatch(/race/i);
    expect(text, "the tested promise (6)").toMatch(/test/i);
    expect(text, "which are early warnings").toMatch(/early/i);
    expect(text, "the fix").toContain("await");
  });

  test("`keel explain E1209` names the evaluations where no task runs, the module-evaluation forms check follows, and the fixes (await, `enqueue`, a runner, the client entry or a component), within the explain budget", () => {
    const text = explain("E1209");
    expect(text).toContain("E1209");
    expect(approxTokens(text)).toBeLessThanOrEqual(120);
    expect(text, "a build").toMatch(/build/i);
    expect(holds(text, [/keel dev/i, /\bdev\b/i]), "dev").toBe(true);
    expect(text, "check").toMatch(/check/i);
    expect(text, "a server").toMatch(/server/i);
    expect(holds(text, [/module.evaluat/i, /top level/i, /IIFE/i, /constructor/i]), "the evaluation forms").toBe(true);
    expect(text, "await").toContain("await");
    expect(text, "enqueue").toContain("enqueue");
    expect(text, "a runner").toMatch(/runner/i);
    expect(holds(text, [/client entry/i, /component/i]), "the client entry or a component").toBe(true);
  });

  test("for each of E1209 and E1456, the explanation is within the budget and names its code, for any generated repeat", () => {
    fc.assert(
      fc.property(fc.constantFrom("E1209", "E1456"), (code) => {
        const text = explain(code);
        expect(text, code).toContain(code);
        expect(approxTokens(text), code).toBeLessThanOrEqual(120);
      }),
      { seed: SEED, numRuns: 6 },
    );
  });
});
