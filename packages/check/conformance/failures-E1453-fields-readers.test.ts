// Spec: k.failures, clause "`class S { last?: R; n = 0 }`, not exported, with `const s = new S()`, `s.last = rr()` and `use(s.n)` is one E1453 at `last`, message `Result discarded: narrow on r.ok and handle r.error`; with `const codeOf = (r: R) => (r.ok ? null : r.error.code)` and `const pass = (r: R) => r` in the file, `const rs = [rr(), rr()]` followed by `use(rs.map(codeOf))` is none, and followed by `use(rs.map(pass).length)` one E1453 at `rs`."
// k.stored Places "a class field whose type is direct: a `private` or `#` field, and any field of a class that is not exported."
// k.stored Reads "7. the receiver of a method call given a function, a literal or a name bound to one in the file, whose parameter takes the elements and has a read of position 1, 2, 4, 5 or 6 in its body … An element the function returns counts only through the call's own result, when that keeps a carrier and stands in a position of this list."
// The type pass is on. `S`, `codeOf` and `pass` are top-level declarations of `modules/m/a.ts`; the statements are those of an exported `async function f()` after the declarations of stored-support.ts.
// Reading: the clause names the message at `last` only, so code and position alone are asserted at `rs`. A named reader given to `forEach` is held as one given to `map` (Reads 7 names no method).
import { describe, test } from "vitest";
import { CHECK_CASE_BOUND } from "./check-time.ts";
import { DISCARDED, R, expectDiags, expectNone, inFn, proj, want } from "./stored-support.ts";

const S = `type R = ${R}\nclass S { last?: R; n = 0 }\n`;
const READERS = `type R = ${R}
const codeOf = (r: R) => (r.ok ? null : r.error.code)
const pass = (r: R) => r
`;

describe("k.failures: a field of a class that is not exported is a place; a named reader reads", () => {
  test(
    `\`class S { last?: R; n = 0 }\`, not exported, with \`const s = new S()\`, \`s.last = rr()\` and \`use(s.n)\` is one E1453 at \`last\`, message \`${DISCARDED}\``,
    () => {
      expectDiags(proj(inFn("const s = new S()\ns.last = rr()\nuse(s.n)", S)), [want("E1453", "last?: R", DISCARDED)]);
    },
    CHECK_CASE_BOUND,
  );

  test(
    "with `codeOf` and `pass` in the file, `const rs = [rr(), rr()]` followed by `use(rs.map(codeOf))` is none",
    () => {
      expectNone(proj(inFn("const rs = [rr(), rr()]\nuse(rs.map(codeOf))", READERS)));
    },
    CHECK_CASE_BOUND,
  );

  test(
    "with `codeOf` and `pass` in the file, `const rs = [rr(), rr()]` followed by `use(rs.map(pass).length)` is one E1453 at `rs`",
    () => {
      expectDiags(proj(inFn("const rs = [rr(), rr()]\nuse(rs.map(pass).length)", READERS)), [
        want("E1453", "rs = [rr(), rr()]"),
      ]);
    },
    CHECK_CASE_BOUND,
  );

  test(
    "a named function that reads `r.error`, given to `forEach`, reads: `const show = (r: R) => { if (!r.ok) use(r.error) }` with `const rs = [rr(), rr()]` and `rs.forEach(show)` is none",
    () => {
      const head = `type R = ${R}\nconst show = (r: R) => { if (!r.ok) use(r.error) }\n`;
      expectNone(proj(inFn("const rs = [rr(), rr()]\nrs.forEach(show)", head)));
    },
    CHECK_CASE_BOUND,
  );
});
