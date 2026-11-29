// k.stored Keeps "A type keeps a carrier when it is direct, or an object type, a default library's aside, with a property whose type keeps one; types naming each other keep what any one keeps; each reading goes five object types of one declaration deep at most."
// k.given Meeting a type "Where a parameter's type keeps it only through a type parameter of the function called (`hand<T>(x: T)`, …, `new Box(p)`), the argument is carried on only when the call's result keeps a carrier. The result then stands for the argument: it is judged where it stands, and a name it initializes is a place (k.stored Places)."
// k.given Lost "… where the type it meets keeps none, is reported at the value: … a type parameter the result does not carry …".
// k.given Parameters "a parameter whose written type is an object type declared in a file E1456 reads (an interface, an alias, a class, a type written in place; a component's props among them) is a place for each property, through such object types (none entered twice on the way, one declaration's five deep at most), whose type is a promise, a `Result` or a union with one."
// Reading: "one declaration's object types" are the object types one declaration makes, `interface Box<T> { v: T }` instantiated in `Box<Box<R>>` among them; depth counts them from the outside in, so `Box<R>` holds its carrier one deep. The probe is k.given's `box` clause: `wrap(rr())` with `wrap<T>(x: T)` returning `T` inside `depth` `Box`es. Within the bound the result keeps the carrier, so the name it initializes is a place, judged by k.stored Reads (`use(a)` reads nothing, `return c` reads). Beyond it no type keeps the carrier: the result does not carry the type parameter, so the argument is lost at the value.
// A type that grows as it expands (`Grow<T>` holds `Grow<{ v: T }>`, a new type at each level, as Playwright's `expect` does) is ended by the bound: each such case completes within its bound, and is judged by what the walk sees within five levels.
// Reading of "types naming each other keep what any one keeps": `A<T> { b: B<T>; r: T }` beside `B<T> { a: A<T> }`, instantiated at `R`, both keep the `Result`, whichever the file asks of first; the probe is the same `wrap` call, one for each type, in both orders of the statements and of the declarations. The declarations take `T` so that the `wrap` probe applies: at `R` they are `A { b: B; r: R }` and `B { a: A }`.
// Seed 1337 for the two properties (the law of a cycle in any order of asking, and the law of the bound at any depth from 1 to 8); each depth from 1 to 5 and three beyond are also checked one by one.
// Each case over a cycle or a growing type carries a `testTime` bound: what it covers is that the walk ends. The type pass is on. Fixtures are source text of `modules/m/a.ts` after the declarations of stored-support.ts.
import { testTime } from "@keel/tooling/test-time";
import fc from "fast-check";
import { describe, test } from "vitest";
import { CHECK_CASE_BOUND } from "./check-time.ts";
import {
  LOST,
  NOT_READ,
  R,
  RESULT_LOST,
  RESULT_PARAMETER,
  SEED,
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

  test(
    "a type that grows as it expands through an index signature ends: with `interface Grow<T> { [k: string]: T | Grow<{ v: T }> }`, `const a = grow(rr())` with `use(a)` is one E1453 at `a` and `const b = grow(save())` with `use(b)` one E1456 at `b`",
    () => {
      expectDiags(proj(growingIndex("T | ")), [want("E1453", "a = grow", NOT_READ), want("E1456", "b = grow", STORED)]);
    },
    // Covers the walk over an index signature whose type is a new instantiation at each level: it ends.
    testTime(120_000),
  );

  test(
    "a type that grows as it expands through an index signature ends: with `interface Grow<T> { [k: string]: Grow<{ v: T }> }`, whose `T` is never within five levels, `grow(rr())` and `grow(save())` lose their arguments, one E1453 and one E1456 at the argument",
    () => {
      expectDiags(proj(growingIndex("")), [want("E1453", "rr())", RESULT_LOST), want("E1456", "save())", LOST)]);
    },
    // Covers the walk over an index signature that grows and never reaches its carrier: it ends at the bound.
    testTime(120_000),
  );
});

/** `interface Grow<T>` whose index signature grows; `grow` returns one. */
function growingIndex(member: string): string {
  return top(
    [
      `interface Grow<T> { [k: string]: ${member}Grow<{ v: T }> }`,
      "function grow<T>(x: T): Grow<T> {\n  throw new Error(String(x))\n}",
      "export function f(): void {\n  const a = grow(rr())\n  use(a)\n  const b = grow(save())\n  use(b)\n}",
    ].join("\n"),
  );
}

/**
 * `n` interfaces `C0<T>` … `C<n-1><T>`, each naming the next (the last the first), `r: T` in those of `holds`, declared
 * in the order `declOrder`; `wrapK<T>(x: T): CK<T>` for each; in `f`, `const aK = wrapK(rrK())` with `use(aK)` in the
 * order `askOrder`. Each `rrK` is a maker of `R` of its own, so each argument is its own call.
 */
function cycle(n: number, holds: readonly number[], declOrder: readonly number[], askOrder: readonly number[]): string {
  const decls = declOrder.map(
    (k) => `interface C${k}<T> { next: C${(k + 1) % n}<T>${holds.includes(k) ? "; r: T" : ""} }`,
  );
  const makers = Array.from({ length: n }, (_, k) => `declare const rr${k}: () => ${R}`);
  const wraps = Array.from(
    { length: n },
    (_, k) => `function wrap${k}<T>(x: T): C${k}<T> {\n  throw new Error(String(x))\n}`,
  );
  const asks = askOrder.map((k) => `  const a${k} = wrap${k}(rr${k}())\n  use(a${k})`);
  return top([...makers, ...decls, ...wraps, `export function f(): void {\n${asks.join("\n")}\n}`].join("\n"));
}

describe("k.stored Keeps: types naming each other keep what any one keeps", () => {
  for (const [label, declOrder, askOrder] of [
    ["`A` asked first", [0, 1], [0, 1]],
    ["`B` asked first", [0, 1], [1, 0]],
    ["`B` declared and asked first", [1, 0], [1, 0]],
    ["`B` declared first, `A` asked first", [1, 0], [0, 1]],
  ] as const) {
    test(
      `with \`A<T> { b: B<T>; r: T }\` and \`B<T> { a: A<T> }\`, ${label}: both keep the \`Result\`, so \`const a = wrapA(rr())\` and \`const b = wrapB(rr())\`, each with only \`use\`, are one E1453 each at the name, k.stored's message`,
      () => {
        // `C0` is `A` (it holds `r`), `C1` is `B`.
        expectDiags(proj(cycle(2, [0], declOrder, askOrder)), [
          want("E1453", "a0 = wrap0", NOT_READ),
          want("E1453", "a1 = wrap1", NOT_READ),
        ]);
      },
      // Covers a walk over two types naming each other, in each order of asking: it ends with both kept.
      testTime(120_000),
    );
  }

  test(
    "for any two or three interfaces naming each other in a cycle of which at least one has a direct `Result` property, each keeps a carrier in any order of declaring and of asking: each `const aK = wrapK(rrK())` with only `use` is one E1453 at its name",
    () => {
      const shape = fc.integer({ min: 2, max: 3 }).chain((n) =>
        fc.record({
          n: fc.constant(n),
          holds: fc.uniqueArray(fc.integer({ min: 0, max: n - 1 }), { minLength: 1, maxLength: n }),
          declOrder: fc.shuffledSubarray(
            Array.from({ length: n }, (_, k) => k),
            { minLength: n, maxLength: n },
          ),
          askOrder: fc.shuffledSubarray(
            Array.from({ length: n }, (_, k) => k),
            { minLength: n, maxLength: n },
          ),
        }),
      );
      fc.assert(
        fc.property(shape, ({ n, holds, declOrder, askOrder }) => {
          const label = `n ${n}, r in ${holds.join(",")}, declared ${declOrder.join(",")}, asked ${askOrder.join(",")}`;
          expectDiags(
            proj(cycle(n, holds, declOrder, askOrder)),
            Array.from({ length: n }, (_, k) => want("E1453", `a${k} = wrap${k}`, NOT_READ)),
            label,
          );
        }),
        { seed: SEED, numRuns: 8 },
      );
    },
    // Covers eight walks over cycles of two or three types: each ends with every type kept.
    testTime(8 * 120_000),
  );

  test(
    "for any nesting depth from 1 to 8 of one declaration's object types, a carrier at depth five or less is kept (the name is a place, one E1453 or E1456 at it) and one deeper is not (the argument is lost at the value)",
    () => {
      fc.assert(
        fc.property(fc.integer({ min: 1, max: 8 }), (depth) => {
          const wants =
            depth <= 5
              ? [want("E1453", "a = wrap", NOT_READ), want("E1456", "b = wrap", STORED)]
              : [
                  want("E1453", "rr())", RESULT_LOST),
                  want("E1456", "save())", LOST),
                  want("E1453", "rr2())", RESULT_LOST),
                ];
          expectDiags(proj(atDepth(depth)), wants, `depth ${depth}`);
        }),
        { seed: SEED, numRuns: 8 },
      );
    },
    // Covers eight checks of a nesting up to eight levels of one declaration.
    testTime(8 * 120_000),
  );
});
