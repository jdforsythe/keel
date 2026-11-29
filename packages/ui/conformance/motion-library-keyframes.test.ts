// Spec: k.motion, clause "A library's names keep their id: `acme.rise` is `@keyframes k-acme-rise`."
// Seed: 1337 (property over the library id and name).
// Assumed: the library's keyframes are keyed `acme.rise` in the tokens a project holds (k.looks: a name may be `<id>.<name>`), and `--k-keyframes-acme-rise` holds `k-acme-rise` as `--k-keyframes-<k>` holds `k-<k>`.
import fc from "fast-check";
import { describe, expect, test } from "vitest";
import { SEED, accepted, css, rulesOf } from "./motion-support.ts";

const tokens = (key: string) => ({
  opacity: { 0: "0", 1: "1" },
  keyframes: { [key]: { from: { opacity: "0" }, to: { opacity: "1" } } },
});

describe("k.motion CSS: a library's keyframes", () => {
  test("`acme.rise` is `@keyframes k-acme-rise`", () => {
    expect(accepted(tokens("acme.rise"))).toBe(true);
    const c = css(tokens("acme.rise")).css;
    expect(c).toContain("@keyframes k-acme-rise{");
    expect(
      rulesOf(c, (s) => s === ":root").some((r) => r.body.split(";").includes("--k-keyframes-acme-rise:k-acme-rise")),
    ).toBe(true);
  });

  test("for any `<id>.<name>`, the rule is `@keyframes k-<id>-<name>` (property)", () => {
    const part = fc.stringMatching(/^[a-z][a-z0-9]{0,8}$/);
    fc.assert(
      fc.property(part, part, (id, name) => {
        expect(css(tokens(`${id}.${name}`)).css).toContain(`@keyframes k-${id}-${name}{`);
      }),
      { seed: SEED, numRuns: 40 },
    );
  });
});
