// Spec: k.failures, clause "`setTimeout(tick.bind(null))` with `async function tick()` is one E1456 at `tick`, the timer's message (k.floating 3); `const { n, ...others } = o` with `use(others)`, `o` a parameter typed `{ n: number; r: R }`, is one E1453 at `others`, message `Result's failure not read: return r, or use r.error`."
// k.given Containers "an element taken from it (an element read, a `for…of` name, a callback's parameter, the rest of a pattern) holds the `Result`, read through the property."
// k.stored Refusals "Of the places with no read, one that a move leads from is not reported: the diagnostic is where the moves end".
// The type pass is on. Fixtures are top-level declarations of `modules/m/a.ts` after the declarations of stored-support.ts.
// Reading: the timer's message is k.floating 3's, as stored-support.ts holds it.
import { describe, test } from "vitest";
import { CHECK_CASE_BOUND } from "./check-time.ts";
import { NOT_READ, R, TIMER, expectDiags, proj, top, want } from "./stored-support.ts";

describe("k.failures: a bound `async` function given to a timer, and the rest of a pattern", () => {
  test(
    `\`setTimeout(tick.bind(null))\` with \`async function tick()\` is one E1456 at \`tick\`, message \`${TIMER}\``,
    () => {
      expectDiags(proj(top("async function tick() { await save() }\nsetTimeout(tick.bind(null))")), [
        want("E1456", "tick.bind(null)", TIMER),
      ]);
    },
    CHECK_CASE_BOUND,
  );

  test(
    `\`const { n, ...others } = o\` with \`use(others)\`, \`o\` a parameter typed \`{ n: number; r: R }\`, is one E1453 at \`others\`, message \`${NOT_READ}\``,
    () => {
      const src = top(
        `export function g(o: { n: number; r: ${R} }) {\n  const { n, ...others } = o\n  use(others)\n  return n\n}`,
      );
      expectDiags(proj(src), [want("E1453", "others } = o", NOT_READ)]);
    },
    CHECK_CASE_BOUND,
  );
});
