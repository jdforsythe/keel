// compileStyles at its edges: rules of equal order are written in class-name order whatever the usage order, and a look
// name in E1801's message is cut at 40 characters.
import { compileStyles } from "@keel/ui/css";
import { defineTokens } from "@keel/ui/tokens";
import { describe, expect, it } from "vitest";

const tokens = defineTokens({
  color: { fg: "#111" },
  space: { 0: "0", 1: "4px" },
  size: { card: "320px", wide: "640px" },
});

describe("compileStyles: rule order", () => {
  it("two classes whose tokens sit at the same index of different groups are written in class-name order, either way round", () => {
    // `w` reads `size` then `space`: `card` and `0` are each the first of their group, so the rules tie on order.
    const one = compileStyles({ tokens, usages: [{ props: { w: "card" } }, { props: { w: "0" } }] });
    const two = compileStyles({ tokens, usages: [{ props: { w: "0" } }, { props: { w: "card" } }] });
    expect(two.css).toBe(one.css);
    const [a] = one.classes[0] ?? [];
    const [b] = one.classes[1] ?? [];
    if (a === undefined || b === undefined) throw new Error("fixture: no class");
    const [lo, hi] = a < b ? [a, b] : [b, a];
    expect(one.css.indexOf(`.${lo}{`)).toBeGreaterThanOrEqual(0);
    expect(one.css.indexOf(`.${lo}{`)).toBeLessThan(one.css.indexOf(`.${hi}{`));
  });
});

describe("compileStyles: E1801 for a look that is not a token", () => {
  it("names the look cut to its first 40 characters of JSON", () => {
    const look = "x".repeat(60);
    expect(() => compileStyles({ tokens, usages: [{ props: {}, look }] })).toThrow(
      `look=${JSON.stringify(look).slice(0, 40)} is not a look token`,
    );
    expect(() => compileStyles({ tokens, usages: [{ props: {}, look }] })).not.toThrow(`look="${look}`);
  });
});
