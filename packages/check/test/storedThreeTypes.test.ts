// k.stored Keeps: "types naming each other keep what any one keeps". Three interfaces naming each other, a `Result` in
// one: T1 names T2 and T0, T2 names T1 and T0 and holds the `Result`, T0 names T2. A parameter of each type keeps the
// `Result`, so each unread parameter is E1453, whichever type the check reads first; so is a parameter of a fourth type
// that names one of the three, the walk entering their cycle from a frame below it.
import { testTime } from "@keel/tooling/test-time";
import { describe, expect, test } from "vitest";
import { R, errors, judged, top } from "./stored-support.ts";

const BOUND = testTime(60_000);
const TYPES = `interface T0 { two: T2 }\ninterface T1 { two: T2; zero: T0 }\ninterface T2 { one: T1; zero: T0; r: ${R} }\n`;

/** The diagnostics of `source` as `code at-text`, the fixture compiling. */
const found = (source: string): string[] => {
  expect(errors(source), source).toEqual([]);
  return judged(source).map((d) => `${d.code} ${d.at.split(/[\s(:;,=]/)[0] ?? ""}`);
};

describe("three types naming each other, a Result in one", () => {
  const orders = [
    ["T0", "T1", "T2"],
    ["T0", "T2", "T1"],
    ["T1", "T0", "T2"],
    ["T1", "T2", "T0"],
    ["T2", "T0", "T1"],
    ["T2", "T1", "T0"],
  ];
  for (const order of orders)
    test(
      `parameters typed ${order.join(", ")}, each unread: one E1453 at each`,
      () => {
        const params = order.map((t, i) => `p${i}: ${t}`).join(", ");
        const uses = order.map((_, i) => `use(p${i})`).join("\n  ");
        const source = top(`${TYPES}export function f(${params}): void {\n  ${uses}\n}`);
        expect(found(source)).toEqual(order.map((_, i) => `E1453 p${i}`));
      },
      BOUND,
    );
});

describe("a type outside the cycle that names one of the three", () => {
  test(
    "a parameter typed by it keeps the Result: E1453",
    () => {
      const cycle = `interface A { b: B; c: C }\ninterface B { a: A; r: ${R} }\ninterface C { a: A; b: B }\n`;
      const source = top(`${cycle}interface Wrap { c: C }\nexport function f(w: Wrap): void {\n  use(w)\n}`);
      expect(found(source)).toEqual(["E1453 w"]);
    },
    BOUND,
  );
});
