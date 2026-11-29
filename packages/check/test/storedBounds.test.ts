// The walks of k.stored Keeps and k.given Parameters end on every type: one that grows as it expands, a cycle of
// interfaces, a class that names itself, a literal nested two hundred deep. Each case ends within its bound and gives
// the verdict the text states: within five levels of one declaration a carrier is seen, beyond them it is not.
import { testTime } from "@keel/tooling/test-time";
import { describe, expect, test } from "vitest";
import { carrierKinds } from "../src/internal/carrierKinds.ts";
import { R, errors, judged, programOf, top, typeNamed } from "./stored-support.ts";

const RESULT = 2;
const PROMISE = 1;
const RESULT_TYPE =
  "{ readonly ok: true; readonly value: number } | { readonly ok: false; readonly error: { code: 'm.t' } }";
const BOUND = testTime(60_000);

/** The diagnostics of `source` as `code at-text`, the fixture compiling. */
const found = (source: string): string[] => {
  expect(errors(source), source).toEqual([]);
  return judged(source).map((d) => `${d.code} ${d.at.split(/[\s(:;,=]/)[0] ?? ""}`);
};
const nest = (depth: number, open: string, close: string, inner: string): string =>
  `${open.repeat(depth)}${inner}${close.repeat(depth)}`;

describe("a type that grows as it expands (k.stored Keeps, k.given Parameters)", () => {
  const grow = "interface Grow<T> { value: T; deeper: Grow<{ v: T }> }\n";
  test(
    "a parameter typed by one ends: its carrier one deep is a place, unread",
    () => {
      expect(found(top(`${grow}export function p(t: Grow<${R}>): void {\n  use(t)\n}`))).toEqual(["E1453 t"]);
      expect(found(top(`${grow}export function p(t: Grow<${R}>) {\n  return t\n}`))).toEqual([]);
    },
    BOUND,
  );

  test(
    "a parameter whose carrier is never within five levels of the type that grows holds none",
    () => {
      const never = "interface Grow<T> { deeper: Grow<{ v: T }> }\n";
      expect(found(top(`${never}export function p(t: Grow<${R}>): void {\n  use(t)\n}`))).toEqual([]);
    },
    BOUND,
  );

  test(
    "an index signature that grows, and a call as a statement whose result grows, end",
    () => {
      const index = "interface Wide<T> { [k: string]: Wide<T[]> }\ndeclare const wide: () => Wide<number>\n";
      expect(found(top(`${index}export function f(): void {\n  const w = wide()\n  use(w)\n}`))).toEqual([]);
      const statement = `${grow}declare function g<T>(x: T): Grow<T>\n`;
      expect(found(top(`${statement}export function f(): void {\n  g(1)\n}`))).toEqual([]);
    },
    BOUND,
  );
});

describe("mutually recursive interfaces (k.stored Keeps, k.given Parameters)", () => {
  const pair = "interface A<T> { b: B<T>; v: T }\ninterface B<T> { a: A<T> }\n";
  const param = (depth: number): string =>
    top(`${pair}export function p(x: ${nest(depth, "A<", ">", R)}): void {\n  use(x)\n}`);
  test(
    "a `Result` one and five `A`s deep is a place of the parameter, unread: one E1453 at it",
    () => {
      expect(found(param(1))).toEqual(["E1453 x"]);
      expect(found(param(5))).toEqual(["E1453 x"]);
    },
    BOUND,
  );

  test(
    "a `Result` six `A`s deep is beyond the bound: no place, no diagnostic",
    () => {
      expect(found(param(6))).toEqual([]);
    },
    BOUND,
  );

  test(
    "a cycle reached from either end keeps its carrier: `B` keeps the `Result` of `A`, whichever is read first",
    () => {
      const source = `type R = ${RESULT_TYPE}\ninterface A { b: B; r: R }\ninterface B { a: A }\ntype TA = A\ntype TB = B\nexport type { TA, TB }\n`;
      const { sf, checker } = programOf(source);
      const forward = carrierKinds(checker);
      const a = typeNamed(sf, checker, "TA");
      const b = typeNamed(sf, checker, "TB");
      expect([forward.kept(a), forward.kept(b)]).toEqual([RESULT, RESULT]);
      const backward = carrierKinds(checker);
      expect([backward.kept(b), backward.kept(a)]).toEqual([RESULT, RESULT]);
    },
    BOUND,
  );

  test(
    "both ends as parameters: each holds the `Result`, through the other where it must",
    () => {
      const both = `interface A { b: B; r: ${R} }\ninterface B { a: A }\n`;
      expect(found(top(`${both}export function p(x: A, y: B): void {\n  use(x)\n  use(y)\n}`))).toEqual([
        "E1453 x",
        "E1453 y",
      ]);
      expect(
        found(top(`${both}export function p(x: A, y: B) {\n  if (!x.r.ok) return x.r.error\n  return y.a.r\n}`)),
      ).toEqual([]);
    },
    BOUND,
  );
});

describe("a class whose field is its own type", () => {
  test(
    "it ends; its carrier field is a parameter's place, and the class keeps the field's carrier",
    () => {
      const cls = `class Node { next: Node | undefined = undefined; constructor(readonly r: ${R}) {} }\n`;
      expect(found(top(`${cls}export function p(n: Node): void {\n  use(n)\n}`))).toEqual(["E1453 n"]);
      expect(found(top(`${cls}export function p(n: Node) {\n  return n.r\n}`))).toEqual([]);
      const { sf, checker } = programOf(
        "class C { self: C | undefined = undefined; p: Promise<void> = Promise.resolve() }\ntype T = C\nexport type { T }\n",
      );
      expect(carrierKinds(checker).kept(typeNamed(sf, checker, "T"))).toBe(PROMISE);
    },
    BOUND,
  );
});

describe("an object literal type nested two hundred deep", () => {
  const deep = nest(200, "{ v: ", " }", R);
  test(
    "a parameter so typed ends with its `Result` a place: each literal is its own declaration",
    () => {
      expect(found(top(`export function p(x: ${deep}): void {\n  use(x)\n}`))).toEqual(["E1453 x"]);
    },
    BOUND,
  );

  test(
    "a call that returns one, given to `unknown`, is not reported: the `Result` is deeper than a direct property",
    () => {
      expect(found(top(`declare const mk: () => ${deep}\nexport function f(): void {\n  use(mk())\n}`))).toEqual([]);
    },
    BOUND,
  );
});

describe("a member met again on the way to its sites (k.stored Used functions)", () => {
  test(
    "an object literal whose members name each other ends (the fixture's self-reference is a type error; the walk is over syntax)",
    () => {
      const source = top(
        "const ps: Promise<void>[] = []\nconst o = {\n  m(): void { ps.push(save()) },\n  k: o.m || o.x,\n  x: o.k,\n}\nexport function f(): void {\n  o.m()\n  use(ps.length)\n}",
      );
      expect(judged(source).map((d) => `${d.code} ${d.at.slice(0, 2)}`)).toEqual(["E1456 ps"]);
    },
    BOUND,
  );
});
