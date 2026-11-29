// k.stored Keeps "A type keeps a carrier when it is direct, or an object type, a default library's aside, with a property whose type keeps one, each type once, one declaration's object types five deep at most."
// k.given Meeting a type "Where a parameter's type keeps it only through a type parameter of the function called (`hand<T>(x: T)`, …, `new Box(p)`), the argument is carried on only when the call's result keeps a carrier. The result then stands for the argument: it is judged where it stands, and a name it initializes is a place (k.stored Places)."
// k.given Lost "… where the type it meets keeps none, is reported at the value: … a type parameter the result does not carry …".
// k.given Parameters "a parameter whose written type is an object type declared in a file E1456 reads … is a place for each property, at any depth through such object types, whose type is a promise, a `Result` or a union with one."
// Reading: "one declaration's object types" are the object types one declaration makes, `interface Box<T> { v: T }` instantiated in `Box<Box<R>>` among them; depth counts them from the outside in, so `Box<R>` holds its carrier one deep. The probe is k.given's `box` clause: `wrap(rr())` with `wrap<T>(x: T)` returning `T` inside `depth` `Box`es. Within the bound the result keeps the carrier, so the name it initializes is a place, judged by k.stored Reads (`use(a)` reads nothing, `return c` reads). Beyond it no type keeps the carrier: the result does not carry the type parameter, so the argument is lost at the value.
// A type that grows as it expands (`Grow<T>` holds `Grow<{ v: T }>`, a new type at each level, as Playwright's `expect` does) is ended by the bound, not by "each type once": each such case completes within its bound, and is judged by what the walk sees within five levels.
// Seed: none; the space is the depth, small and finite: each depth from 1 to 5 and three beyond are checked. The type pass is on. Fixtures are source text of `modules/m/a.ts` after the declarations of stored-support.ts.
import { testTime } from "@keel/tooling/test-time";
import { describe, test } from "vitest";
import { CHECK_CASE_BOUND } from "./check-time.ts";
import {
  LOST,
  NOT_READ,
  R,
  RESULT_LOST,
  RESULT_PARAMETER,
  STORED,
  expectDiags,
  proj,
  top,
  want,
} from "./stored-support.ts";

const boxes = (depth: number, inner: string): string => `${"Box<".repeat(depth)}${inner}${">".repeat(depth)}`;
const literal = (depth: number, inner: string): string => `${"{ v: ".repeat(depth)}${inner}${" }".repeat(depth)}`;

/** `wrap` returns its argument inside `depth` `Box`es; `a` and `b` are used only by `use`, `c` is returned. */
const atDepth = (depth: number): string =>
  top(
    [
      `declare const rr2: () => ${R}`,
      "interface Box<T> { v: T }",
      `function wrap<T>(x: T): ${boxes(depth, "T")} {\n  return ${literal(depth, "x")}\n}`,
      "export function f(): void {\n  const a = wrap(rr())\n  use(a)\n  const b = wrap(save())\n  use(b)\n}",
      "export function g() {\n  const c = wrap(rr2())\n  return c\n}",
    ].join("\n"),
  );

const WITHIN = [1, 2, 3, 4, 5] as const;
const BEYOND = [6, 7, 8] as const;

/** `grow` returns a `Grow<T>`; `value: T` puts the carrier one deep, and without it the carrier is only ever deeper than any bound. */
const growing = (members: string): string =>
  top(
    [
      `interface Grow<T> { ${members}deeper: Grow<{ v: T }> }`,
      "function grow<T>(x: T): Grow<T> {\n  throw new Error(String(x))\n}",
      "export function f(): void {\n  const a = grow(rr())\n  use(a)\n  const b = grow(save())\n  use(b)\n}",
    ].join("\n"),
  );

describe("k.stored Keeps: one declaration's object types five deep at most", () => {
  for (const depth of WITHIN) {
    test(
      `a carrier ${depth} \`Box\`${depth === 1 ? "" : "es"} deep is kept and judged: \`const a = wrap(rr())\` with \`use(a)\` is one E1453 at \`a\` and \`const b = wrap(save())\` with \`use(b)\` one E1456 at \`b\`, k.stored's messages; \`const c = wrap(rr2())\` with \`return c\` is none`,
      () => {
        expectDiags(proj(atDepth(depth)), [want("E1453", "a = wrap", NOT_READ), want("E1456", "b = wrap", STORED)]);
      },
      CHECK_CASE_BOUND,
    );
  }

  for (const depth of BEYOND) {
    test(
      `a carrier ${depth} \`Box\`es deep, beyond five, is kept by no type: each of \`wrap(rr())\`, \`wrap(save())\` and \`wrap(rr2())\` loses its argument, one E1453 or E1456 at the argument with k.given's lost message, and no name is a place`,
      () => {
        expectDiags(proj(atDepth(depth)), [
          want("E1453", "rr())", RESULT_LOST),
          want("E1456", "save())", LOST),
          want("E1453", "rr2())", RESULT_LOST),
        ]);
      },
      CHECK_CASE_BOUND,
    );
  }

  test(
    "a type that grows as it expands ends: with `interface Grow<T> { value: T; deeper: Grow<{ v: T }> }`, `const a = grow(rr())` with `use(a)` is one E1453 at `a` and `const b = grow(save())` with `use(b)` one E1456 at `b`",
    () => {
      expectDiags(proj(growing("value: T; ")), [
        want("E1453", "a = grow", NOT_READ),
        want("E1456", "b = grow", STORED),
      ]);
    },
    testTime(120_000),
  );

  test(
    "a type that grows as it expands ends: with `interface Grow<T> { deeper: Grow<{ v: T }> }`, whose `T` is never within five levels, `grow(rr())` and `grow(save())` lose their arguments, one E1453 and one E1456 at the argument",
    () => {
      expectDiags(proj(growing("")), [want("E1453", "rr())", RESULT_LOST), want("E1456", "save())", LOST)]);
    },
    testTime(120_000),
  );

  test(
    "a parameter typed by a type that grows as it expands ends: `export function p(t: Grow<R>): void { use(t) }`, with `interface Grow<T> { value: T; deeper: Grow<{ v: T }> }`, is one E1453 at `t`, the parameter message",
    () => {
      const src = top(
        `interface Grow<T> { value: T; deeper: Grow<{ v: T }> }\nexport function p(t: Grow<${R}>): void {\n  use(t)\n}`,
      );
      expectDiags(proj(src), [want("E1453", "t: Grow", RESULT_PARAMETER)]);
    },
    testTime(120_000),
  );
});
