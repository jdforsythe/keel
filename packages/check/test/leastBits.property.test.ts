// k.stored Keeps: "types naming each other keep what any one keeps". `leastBits` over a graph of real types of a small
// program, each its own declaration (so the five-level bound never cuts), each with bits of its own and the types it
// names: every type's value is the plain least fixed point, the union of its own bits and of every type it reaches, so
// every member of a group naming each other gets the group's bits and what the group reaches, whatever the order of
// asking, across two tables sharing the stack. Property seed: 1337.
import fc from "fast-check";
import type ts from "typescript";
import { describe, expect, test } from "vitest";
import { leastBits } from "../src/internal/leastBits.ts";
import { SEED, programOf, typeNamed } from "./stored-support.ts";

const N = 8;
const source = Array.from({ length: N }, (_, i) => `interface I${i} { v${i}: number }\ntype T${i} = I${i}\n`).join("");
const { sf, checker } = programOf(source);
const types: readonly ts.Type[] = Array.from({ length: N }, (_, i) => typeNamed(sf, checker, `T${i}`));
const indexOf = new Map(types.map((t, i) => [t, i]));

/** The least fixed point by iteration to a fixed point: value(i) = own(i) | value(each part of i). */
function reference(parts: readonly (readonly number[])[], own: readonly number[]): number[] {
  const value = own.map((b) => b);
  for (let changed = true; changed; ) {
    changed = false;
    parts.forEach((ps, i) => {
      const next = ps.reduce((b, p) => b | (value[p] ?? 0), value[i] ?? 0);
      if (next !== value[i]) {
        value[i] = next;
        changed = true;
      }
    });
  }
  return value;
}

/**
 * Walks of `leastBits` over the graph, node `i` in table `table[i]`; `ask(i)` is the walk's value of type `i`, and
 * `steps()` how many types the walks have read so far.
 */
function walker(parts: readonly (readonly number[])[], own: readonly number[], table: readonly boolean[]) {
  const make = leastBits();
  let count = 0;
  const walks: ((t: ts.Type) => number)[] = [];
  const ask = (i: number): number => {
    const walk = walks[table[i] === true ? 1 : 0];
    const t = types[i];
    if (walk === undefined || t === undefined) throw new Error(`no type ${i}`);
    return walk(t);
  };
  const step = (t: ts.Type): number => {
    count++;
    const i = indexOf.get(t) ?? -1;
    return (parts[i] ?? []).reduce((b, p) => b | ask(p), own[i] ?? 0);
  };
  walks.push(make(step), make(step));
  return { ask, steps: (): number => count };
}

/** The nodes reachable from `from`, itself included. */
function reached(from: number, parts: readonly (readonly number[])[]): number[] {
  const seen = new Set<number>([from]);
  for (const i of seen) for (const p of parts[i] ?? []) seen.add(p);
  return [...seen];
}

const graph = fc.integer({ min: 1, max: N }).chain((n) =>
  fc.record({
    parts: fc.array(fc.uniqueArray(fc.nat(n - 1), { maxLength: 3 }), { minLength: n, maxLength: n }),
    own: fc.array(fc.oneof(fc.constant(0), fc.integer({ min: 1, max: 15 })), { minLength: n, maxLength: n }),
    table: fc.array(fc.boolean(), { minLength: n, maxLength: n }),
    asks: fc.array(fc.nat(n - 1), { minLength: 1, maxLength: 2 * n }),
  }),
);

describe("leastBits", () => {
  test("every type's value is the least fixed point, whatever the order of asking, over two tables (property)", () => {
    fc.assert(
      fc.property(graph, ({ parts, own, table, asks }) => {
        const want = reference(parts, own);
        const { ask } = walker(parts, own, table);
        for (const i of asks) expect(ask(i), `type ${i}`).toBe(want[i]);
      }),
      { seed: SEED, numRuns: 400 },
    );
  });

  test("a value is kept for every later walk: once a type is asked, asking it or any type it reaches reads nothing (property)", () => {
    fc.assert(
      fc.property(graph, ({ parts, own, table, asks }) => {
        const { ask, steps } = walker(parts, own, table);
        for (const i of asks) ask(i);
        const before = steps();
        const kept = [...new Set(asks.flatMap((i) => reached(i, parts)))];
        for (const i of kept) ask(i);
        expect(steps() - before).toBe(0);
      }),
      { seed: SEED, numRuns: 400 },
    );
  });

  test("three types naming each other, bits on one: each gets them, asked in any order", () => {
    // T1 names T2 and T0, T2 names T1 and T0, T0 names T2; only T2 has bits.
    const parts = [[2], [2, 0], [1, 0]];
    const own = [0, 0, 4];
    for (const order of [
      [0, 1, 2],
      [0, 2, 1],
      [1, 0, 2],
      [1, 2, 0],
      [2, 0, 1],
      [2, 1, 0],
    ]) {
      const { ask } = walker(parts, own, [false, false, false]);
      expect(
        order.map((i) => ask(i)),
        order.join(),
      ).toEqual([4, 4, 4]);
    }
  });
});
