// Spec: k.floating, clause "`keel explain E1456` names, for an `async` callback, the owners `Handler`, a task's work and `out.task`, and for a stored promise what reads it."
// Spec: k.given, clause "`keel explain E1453` names the stored `Result`, the lost type and the unread parameter with what to write, within the explain budget."
// Seed 1337 (the property below). `explain` is `@keel/check/explain`'s; "within the explain budget" is at most 120 tokens (k.explain: "for every code in `reportedCodes()` it returns at most 120 tokens naming the code"), counted as the neighbouring files count them.
// ASSUMPTION (spec silent on the wording): each named item is asserted as a word the text must hold. For E1456: `Handler`; `out.task`; a `task` that is not `out.task` (a task's work); `stored`; and what reads a stored promise, `await` and `return`. For E1453: `stored`; the lost type, by `unknown` or `lost`; `parameter`; and what to write, `r.error` or `return r`.
// ASSUMPTION (k.explain Entry, not a clause sentence): `see` names the sections that hold the rule (k.explain Entry "`see` is printed whole"): k.stored and k.given beside k.floating for E1456 and beside k.failures for E1453, since each section's Rules list the code.
import { explain } from "@keel/check/explain";
import fc from "fast-check";
import { describe, expect, test } from "vitest";
import { SEED, approxTokens } from "./support.ts";

/** The code and the section whose Rules named it before k.stored and k.given did. */
const HOMES: readonly (readonly [string, string])[] = [
  ["E1456", "k.floating"],
  ["E1453", "k.failures"],
];

describe("`keel explain` of E1456 and E1453: the stored, lost and unread forms", () => {
  test("`keel explain E1456` names, for an `async` callback, the owners `Handler`, a task's work and `out.task`, and for a stored promise what reads it", () => {
    const text = explain("E1456");
    expect(text).toContain("E1456");
    expect(text, "the owner `Handler`").toContain("Handler");
    expect(text, "the owner `out.task`").toContain("out.task");
    expect(text, "a task's work").toMatch(/(?<!out\.)\btask\b/);
    expect(text, "a stored promise").toMatch(/stored/i);
    expect(text, "what reads it: await").toContain("await");
    expect(text, "what reads it: return").toMatch(/return/i);
    expect(approxTokens(text)).toBeLessThanOrEqual(120);
  });

  test("`keel explain E1453` names the stored `Result`, the lost type and the unread parameter with what to write, within the explain budget", () => {
    const text = explain("E1453");
    expect(text).toContain("E1453");
    expect(text, "the stored `Result`").toMatch(/stored/i);
    expect(text, "the lost type").toMatch(/unknown|lost/i);
    expect(text, "the unread parameter").toMatch(/parameter/i);
    expect(text, "what to write").toMatch(/r\.error|return r/);
    expect(approxTokens(text)).toBeLessThanOrEqual(120);
  });

  test("for each of E1456 and E1453, `see` names k.stored and k.given beside the section it named, for any generated repeat", () => {
    fc.assert(
      fc.property(fc.constantFrom(...HOMES), ([code, home]) => {
        const text = explain(code);
        for (const section of [home, "k.stored", "k.given"]) expect(text, `${code} see ${section}`).toContain(section);
        expect(approxTokens(text), code).toBeLessThanOrEqual(120);
      }),
      { seed: SEED, numRuns: 4 },
    );
  });
});
