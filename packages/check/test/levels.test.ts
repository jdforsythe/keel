// k.stored Keeps: the bound of one walk over types, five levels of one declaration deep. `levels` on real types of a
// small program: a declaration's sixth level is refused, each `leave` gives a level back, and a type with no
// declaration is never refused.
import { describe, expect, test } from "vitest";
import { levels } from "../src/internal/levels.ts";
import { programOf, typeNamed } from "./stored-support.ts";

const { sf, checker } = programOf(
  "interface Box { v: number }\ntype B = Box\ntype Shape = { a: number }\ntype S = Shape\ntype N = number\n",
);
const box = typeNamed(sf, checker, "B");
const shape = typeNamed(sf, checker, "S");
const num = typeNamed(sf, checker, "N");
const enterN = (g: ReturnType<typeof levels>, t: Parameters<ReturnType<typeof levels>["enter"]>[0], n: number) =>
  Array.from({ length: n }, () => g.enter(t));

describe("levels", () => {
  test("lets in five levels of one declaration and refuses the sixth", () => {
    const g = levels();
    expect(enterN(g, box, 6)).toEqual([true, true, true, true, true, false]);
  });

  test("a leave gives one level back, and leaving every level starts the count again", () => {
    const g = levels();
    enterN(g, box, 5);
    g.leave(box);
    expect(enterN(g, box, 2)).toEqual([true, false]);
    for (let i = 0; i < 5; i++) g.leave(box);
    expect(enterN(g, box, 6)).toEqual([true, true, true, true, true, false]);
  });

  test("counts each declaration on its own, an alias by its alias", () => {
    const g = levels();
    enterN(g, box, 5);
    expect(enterN(g, shape, 6)).toEqual([true, true, true, true, true, false]);
    expect(g.enter(box)).toBe(false);
  });

  test("a type with no declaration is always let in, and a leave of one changes nothing", () => {
    const g = levels();
    expect(enterN(g, num, 7).every((x) => x)).toBe(true);
    g.leave(num);
    g.leave(shape);
    enterN(g, box, 5);
    expect(g.enter(box)).toBe(false);
  });
});
