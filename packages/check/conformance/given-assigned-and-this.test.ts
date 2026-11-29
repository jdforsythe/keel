// Spec: k.given, clause "`let cached: Promise<void> | undefined` with `export const get = () => (cached ??= save())` is none; an exported class's `private items: Promise<void>[]`, pushed to, with an `async` method running `const { items } = this` and `await Promise.all(items)`, is none."
// k.stored Reads "Parentheses, a comma's last operand, an assignment to the place and the branches of `?:`, `&&`, `||` and `??` are seen through."
// k.stored Reads "A use of a place is its name (for a field, a property read or a pattern's property naming it: in its class when `private` or `#`, else in its file)".
// The type pass is on. Fixtures are top-level declarations of `modules/m/a.ts` after the declarations of stored-support.ts.
import { describe, test } from "vitest";
import { CHECK_CASE_BOUND } from "./check-time.ts";
import { expectNone, proj, top } from "./stored-support.ts";

describe("k.given: an assignment returned, and a field read by a pattern", () => {
  test(
    "`let cached: Promise<void> | undefined` with `export const get = () => (cached ??= save())` is none",
    () => {
      expectNone(proj(top("let cached: Promise<void> | undefined\nexport const get = () => (cached ??= save())")));
    },
    CHECK_CASE_BOUND,
  );

  test(
    "an exported class's `private items: Promise<void>[]`, pushed to, with an `async` method running `const { items } = this` and `await Promise.all(items)`, is none",
    () => {
      const src = top(`export class Q {
  private items: Promise<void>[] = []
  add() { this.items.push(save()) }
  async drain() {
    const { items } = this
    await Promise.all(items)
  }
}`);
      expectNone(proj(src));
    },
    CHECK_CASE_BOUND,
  );
});
