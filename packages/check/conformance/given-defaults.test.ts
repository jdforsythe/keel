// Spec: k.given, clause "`function g(r = rr()) {}` is one E1453 at `r`, the parameter message; `function g(p: unknown = rr()) {}` is one E1453 at `rr`, the stored-where-lost message."
// k.given Parameters "a parameter with no written type whose default value's type is direct is a place, and the default is its stored value; under a written type that keeps none the default is refused at the value, as a name's initializer is (Lost);"
// The type pass is on. Each fixture is a top-level declaration of `modules/m/a.ts` after the declarations of stored-support.ts.
import { describe, test } from "vitest";
import { CHECK_CASE_BOUND } from "./check-time.ts";
import { RESULT_PARAMETER, RESULT_STORED_LOST, expectDiags, proj, top, want } from "./stored-support.ts";

describe("k.given Parameters: a parameter's default value is stored in it", () => {
  test(
    `\`function g(r = rr()) {}\` is one E1453 at \`r\`, message \`${RESULT_PARAMETER}\``,
    () => {
      expectDiags(proj(top("function g(r = rr()) {}")), [want("E1453", "r = rr()", RESULT_PARAMETER)]);
    },
    CHECK_CASE_BOUND,
  );

  test(
    `\`function g(p: unknown = rr()) {}\` is one E1453 at \`rr\`, message \`${RESULT_STORED_LOST}\``,
    () => {
      expectDiags(proj(top("function g(p: unknown = rr()) {}")), [want("E1453", "rr()) {}", RESULT_STORED_LOST)]);
    },
    CHECK_CASE_BOUND,
  );
});
