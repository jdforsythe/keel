// carrierKinds (k.stored Keeps): which types are direct, which keep a carrier, which keep none. Seed 1337.
import fc from "fast-check";
import { describe, expect, test } from "vitest";
import { carrierKinds } from "../src/internal/carrierKinds.ts";
import { SEED, programOf, typeNamed } from "./stored-support.ts";

const PROMISE = 1;
const RESULT = 2;
const DIRECT = 4;
const RESULT_TYPE =
  "{ readonly ok: true; readonly value: number } | { readonly ok: false; readonly error: { code: 'm.t' } }";
/** The bits `carrierKinds` gives the type written as `text`: `[direct, kept]`. */
const bits = (text: string): readonly [number, number] => {
  const { sf, checker } = programOf(`type T = ${text}\nexport type { T }\n`);
  const kinds = carrierKinds(checker);
  const t = typeNamed(sf, checker, "T");
  return [kinds.direct(t), kinds.kept(t)];
};
/** The collections of k.stored Keeps, each around `X`. */
const WRAPS: readonly ((x: string) => string)[] = [
  (x) => `(${x})[]`,
  (x) => `readonly (${x})[]`,
  (x) => `[${x}, number]`,
  (x) => `Set<${x}>`,
  (x) => `ReadonlySet<${x}>`,
  (x) => `Map<string, ${x}>`,
  (x) => `Map<${x}, true>`,
  (x) => `ReadonlyMap<string, ${x}>`,
  (x) => `Iterable<${x}>`,
  (x) => `Iterator<${x}>`,
  (x) => `Record<string, ${x}>`,
  (x) => `{ [k: string]: ${x} }`,
  (x) => `${x} | undefined`,
  (x) => `${x} | null`,
];

describe("carrierKinds: k.stored Keeps", () => {
  test("a promise is direct and keeps a promise; a `Result` is direct and keeps a `Result`; a promise of one keeps both", () => {
    expect(bits("Promise<void>")).toEqual([PROMISE | DIRECT, PROMISE | DIRECT]);
    expect(bits("PromiseLike<number>")).toEqual([PROMISE | DIRECT, PROMISE | DIRECT]);
    expect(bits(RESULT_TYPE)).toEqual([RESULT | DIRECT, RESULT | DIRECT]);
    expect(bits(`Promise<${RESULT_TYPE}>`)).toEqual([PROMISE | RESULT | DIRECT, PROMISE | RESULT | DIRECT]);
  });

  test("a `WeakSet` and a `WeakMap` of a direct type are direct", () => {
    expect(bits("WeakSet<Promise<void>>")).toEqual([PROMISE | DIRECT, PROMISE | DIRECT]);
    expect(bits("WeakMap<object, Promise<void>>")).toEqual([PROMISE | DIRECT, PROMISE | DIRECT]);
  });

  test("`Promise<unknown>` keeps the promise and loses its `Result`", () => {
    expect(bits("Promise<unknown>")).toEqual([PROMISE | DIRECT, PROMISE | DIRECT]);
  });

  test("the failed half of a `Result` is a `Result`, alone and beside `undefined`; the half that holds a value is none", () => {
    expect(bits("{ readonly ok: false; readonly error: { code: 'm.t' } }")[0]).toBe(RESULT | DIRECT);
    expect(bits("{ readonly ok: false; readonly error: { code: 'm.t' } } | undefined")[0]).toBe(RESULT | DIRECT);
    expect(bits("{ readonly ok: true; readonly value: number }")).toEqual([0, 0]);
    expect(bits("{ readonly ok: boolean; readonly error?: string }")).toEqual([0, 0]);
  });

  test("a function type, `any`, `unknown`, a primitive and a default library object keep none", () => {
    for (const text of ["() => Promise<void>", "any", "unknown", "string", "number | undefined", "Date", "HTMLElement"])
      expect(bits(text), text).toEqual([0, 0]);
  });

  test("an object type with a property that keeps a carrier keeps it and is not direct, at any depth", () => {
    expect(bits("{ p: Promise<void>; n: number }")).toEqual([0, PROMISE]);
    expect(bits(`{ inner: { r: ${RESULT_TYPE} } }`)).toEqual([0, RESULT]);
    expect(bits("{ ps: Promise<void>[] }")).toEqual([0, PROMISE]);
    expect(bits("{ f: () => Promise<void> }")).toEqual([0, 0]);
  });

  test("for any generated nesting of the collections of Keeps around a promise or a `Result`, the type is direct and keeps that carrier", () => {
    fc.assert(
      fc.property(
        fc.array(fc.constantFrom(...WRAPS), { minLength: 1, maxLength: 3 }),
        fc.constantFrom<readonly [string, number]>(["Promise<void>", PROMISE], [RESULT_TYPE, RESULT]),
        (wraps, [inner, kind]) => {
          const text = wraps.reduce((x, wrap) => wrap(x), inner);
          const [direct, kept] = bits(text);
          expect(direct & DIRECT, text).toBe(DIRECT);
          expect(direct & kind, text).toBe(kind);
          expect(kept, text).toBe(direct);
        },
      ),
      { seed: SEED, numRuns: 25 },
    );
  });

  test("for any generated nesting of object properties around a direct type, the type keeps the carrier and is not direct", () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 4 }), fc.constantFrom(...WRAPS), (depth, wrap) => {
        let text = wrap("Promise<void>");
        for (let i = 0; i < depth; i++) text = `{ a${i}: ${text}; n: number }`;
        expect(bits(text), text).toEqual([0, PROMISE]);
      }),
      { seed: SEED, numRuns: 15 },
    );
  });

  test("a type that names itself is judged once", () => {
    const { sf, checker } = programOf(
      "interface Node { next: Node | undefined; done: Promise<void> }\ntype T = Node\nexport type { T }\n",
    );
    const kinds = carrierKinds(checker);
    expect(kinds.kept(typeNamed(sf, checker, "T"))).toBe(PROMISE);
  });

  test("a generic type that grows as it expands ends, and keeps what its first levels hold", () => {
    const { sf, checker } = programOf(
      "type M<R> = { not: M<R>; resolves: M<Promise<R>>; v: R }\ntype T = M<number>\nexport type { T }\n",
    );
    expect(carrierKinds(checker).kept(typeNamed(sf, checker, "T"))).toBe(PROMISE);
  });

  test("an object type of one declaration nested five deep still keeps its carrier", () => {
    expect(bits("B<B<B<B<Promise<void>>>>>; type B<V> = { v: V }")).toEqual([0, PROMISE]);
  });
});
