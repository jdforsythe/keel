// k.given Lost: a call or `new` whose result is an object with a `Result` in a direct property, judged where its type is
// lost and where a statement ends as a bare `Result` is; one deeper is not held, and one returned to a reader is read.
import { describe, expect, test } from "vitest";
import { R, errors, judged, top } from "./stored-support.ts";

const GIVEN = "Result given where its type is lost: read its error, or type the parameter as a Result";
const RETURNED = "Result returned where its type is lost: read its error, or type the return as a Result";
const STORED = "Result stored where its type is lost: read its error, or type the name as a Result";
const DISCARDED = "Result discarded: narrow on r.ok and handle r.error";
const HEAD = `declare const r1: () => { id: number; c: ${R} }\ndeclare const ar1: () => Promise<{ c: ${R} }>\ndeclare const r2: () => { a: { c: ${R} } }\nfunction ignore(_p: unknown): void {}\nconst drop = (..._xs: unknown[]): void => {}\n`;

/** The diagnostics of `body` inside an exported `async function f()` after `HEAD`: `code at-text message`. */
const found = (body: string, head = ""): string[] => {
  const source = top(`${HEAD}${head}export async function f() {\n  ${body.split("\n").join("\n  ")}\n}`);
  expect(errors(source), source).toEqual([]);
  return judged(source).map((d) => `${d.code} ${d.at.split(/[\s(:;,=]/)[0] ?? ""} ${d.message}`);
};

describe("an object with a `Result` in a direct property, where its type is lost", () => {
  test("given to `unknown`, or to a parameter the function ignores, it is one E1453 at the call, as a bare `Result` is", () => {
    expect(found("ignore(r1())")).toEqual([`E1453 r1 ${GIVEN}`]);
    expect(found("drop(r1())")).toEqual([`E1453 r1 ${GIVEN}`]);
    expect(found("ignore(rr())")).toEqual([`E1453 rr ${GIVEN}`]);
    expect(found("ignore(await ar1())")).toEqual([`E1453 await ${GIVEN}`]);
  });

  test("returned under a written type that keeps none, or stored in a name so typed, it is refused at the value", () => {
    expect(found("return r1()").length).toBe(0);
    const source = top(`${HEAD}export function g(): unknown {\n  return r1()\n}`);
    expect(judged(source).map((d) => `${d.code} ${d.message}`)).toEqual([`E1453 ${RETURNED}`]);
    expect(found("const x: unknown = r1()\nuse(x)")).toEqual([`E1453 r1 ${STORED}`]);
  });

  test("a `new` of a class whose field holds a `Result`, given to `unknown`, is refused at the `new`", () => {
    const head = `export class Held { r: ${R} = rr() }\n`;
    expect(found("ignore(new Held())", head)).toEqual([`E1453 new ${GIVEN}`]);
  });

  test("as a statement, bare or awaited, it is one E1453 at the statement, the discarded message", () => {
    expect(found("r1()")).toEqual([`E1453 r1 ${DISCARDED}`]);
    expect(found("await ar1()")).toEqual([`E1453 await ${DISCARDED}`]);
  });

  test("a `Result` deeper than a direct property is not held: given to `unknown` or as a statement, none", () => {
    expect(found("ignore(r2())")).toEqual([]);
    expect(found("r2()")).toEqual([]);
  });
});

describe("an object with a `Result` in a direct property, where its type keeps it", () => {
  test("returned to a caller that reads it, it is read: none", () => {
    expect(found("const s = load()\nif (!s.c.ok) return s.c.error", "function load() {\n  return r1()\n}\n")).toEqual(
      [],
    );
    expect(
      found(
        "const s = load()\nif (!s.c.ok) return s.c.error",
        `function load(): { id: number; c: ${R} } {\n  return r1()\n}\n`,
      ),
    ).toEqual([]);
  });

  test("given to a parameter typed to hold it, whose function reads it, none at the call", () => {
    const head = `function take(s: { c: ${R} }) {\n  return s.c.ok ? null : s.c.error\n}\n`;
    expect(found("return take(r1())", head)).toEqual([]);
  });

  test("read in place, a property of it is a use like any other: none", () => {
    expect(found("const { c } = r1()\nif (!c.ok) return c.error")).toEqual([]);
    expect(found("return r1().c")).toEqual([]);
  });
});
