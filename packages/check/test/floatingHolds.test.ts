// k.floating 1: what a call's result holds. A promise is held in a property, an element, a tuple member, an index
// signature, a union member, or a type argument of `Map`, `Set`, `Array` or `ReadonlyArray`; a type argument of any
// other generic type holds nothing by itself, only through a property or index signature that reads it.
import { testTime } from "@keel/tooling/test-time";
import { describe, expect, test } from "vitest";
import { errors, inFn, judged } from "./stored-support.ts";

const BOUND = testTime(60_000);

/** The E1456 of `call` as a statement of `async function f()`, after `decls`, the fixture compiling. */
const floats = (decls: string, call: string): string[] => {
  const source = inFn(call, decls);
  expect(errors(source), source).toEqual([]);
  return judged(source)
    .filter((d) => d.code === "E1456")
    .map((d) => d.message);
};

describe("a type argument holds a promise only in a read container (k.floating 1)", () => {
  test(
    "a generic type whose argument is a promise but no property reads it holds none",
    () => {
      expect(
        floats("interface Tag<T> { name: string }\ndeclare const tag: () => Tag<Promise<void>>\n", "tag()"),
      ).toEqual([]);
      expect(
        floats(
          "interface Grow<T> { deeper: Grow<{ v: T }> }\ndeclare const grow: () => Grow<Promise<void>>\n",
          "grow()",
        ),
      ).toEqual([]);
    },
    BOUND,
  );

  test(
    "the same type with a property that reads its argument holds the promise",
    () => {
      expect(
        floats("interface Tag<T> { value: T }\ndeclare const tag: () => Tag<Promise<void>>\n", "tag()"),
      ).toHaveLength(1);
    },
    BOUND,
  );

  test.each([
    ["Map<string, Promise<void>>"],
    ["Set<Promise<void>>"],
    ["Array<Promise<void>>"],
    ["ReadonlyArray<Promise<void>>"],
    ["Record<string, Promise<void>>"],
    ["[number, Promise<void>]"],
  ])(
    "a call returning %s as a statement is one E1456",
    (type) => {
      expect(floats(`declare const c: () => ${type}\n`, "c()")).toHaveLength(1);
    },
    BOUND,
  );
});
