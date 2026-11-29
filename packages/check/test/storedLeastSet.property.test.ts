// The least set of reads (k.stored Least set): a move counts only when the place it moves to has a read. Seed 1337.
import fc from "fast-check";
import { describe, expect, test } from "vitest";
import { SEED, errors, inFn, judged } from "./stored-support.ts";

/** The names reported in `body`, the statements of an `async` function, the fixture compiling. */
const reported = (body: string): string[] => {
  const source = inFn(body);
  expect(errors(source), source).toEqual([]);
  return judged(source)
    .map((d) => d.at.split(/[\s(:;,=]/)[0] ?? "")
    .sort();
};

describe("storedCarriers: the least set (k.stored Least set)", () => {
  test("a place moved only into itself reads nothing", () => {
    expect(reported("let p = save()\np = p")).toEqual(["p"]);
    expect(reported("let ps: Promise<void>[] = [save()]\nps = ps.filter((x) => x !== undefined)")).toEqual(["ps"]);
  });

  test("two places moved only into each other read nothing, and each is reported", () => {
    expect(reported("let a = save()\nlet b = save()\nb = a\na = b")).toEqual(["a", "b"]);
  });

  test("a cycle of three reads nothing, and one await in it reads all three", () => {
    const cycle = "let a = save()\nlet b = save()\nlet c = save()\nb = a\nc = b\na = c";
    expect(reported(cycle)).toEqual(["a", "b", "c"]);
    expect(reported(`${cycle}\nawait b`)).toEqual([]);
  });

  test("a move to a place nothing reads is reported where the moves end", () => {
    expect(reported("const p = save()\nconst q = p\nuse(typeof q)")).toEqual(["q"]);
    expect(reported("const p = save()\nconst q = p\nconst r = q\nuse(typeof r)")).toEqual(["r"]);
    expect(reported("const p = save()\nconst q = p\nconst r = q\nawait r")).toEqual([]);
  });

  test("a move out of a cycle to a place with a read reads the cycle", () => {
    const body = "let a = save()\nlet b = save()\nb = a\na = b\nconst out = a";
    expect(reported(`${body}\nawait out`)).toEqual([]);
    expect(reported(`${body}\nuse(typeof out)`)).toEqual(["a", "b", "out"]);
  });

  test("a `Result` moved in a cycle is E1453 at each place", () => {
    const ds = judged(inFn("let a = rr()\nlet b = rr()\nb = a\na = b"));
    expect(ds.map((d) => `${d.code} ${d.at.slice(0, 1)}`).sort()).toEqual(["E1453 a", "E1453 b"]);
  });

  test("for any moves between places and any awaits, the reported places are those of the least set's complement where the moves end", () => {
    const graph = fc.integer({ min: 1, max: 5 }).chain((n) =>
      fc.record({
        n: fc.constant(n),
        moves: fc.array(fc.tuple(fc.nat({ max: n - 1 }), fc.nat({ max: n - 1 })), { maxLength: 7 }),
        awaited: fc.array(fc.nat({ max: n - 1 }), { maxLength: 2 }),
      }),
    );
    fc.assert(
      fc.property(graph, ({ n, moves, awaited }) => {
        const lines: string[] = [];
        for (let i = 0; i < n; i++) lines.push(`let p${String(i)} = save()`);
        for (const [from, to] of moves) lines.push(`p${String(to)} = p${String(from)}`);
        for (const i of awaited) lines.push(`await p${String(i)}`);
        // The least set: a place is read when it is awaited, or moves to a place that is read.
        const read = new Set<number>(awaited);
        for (let grew = true; grew; ) {
          grew = false;
          for (const [from, to] of moves)
            if (read.has(to) && !read.has(from)) {
              read.add(from);
              grew = true;
            }
        }
        const reaches = (from: number, goal: number): boolean => {
          const seen = new Set<number>();
          const stack = moves.filter(([f]) => f === from).map(([, to]) => to);
          for (let at = stack.pop(); at !== undefined; at = stack.pop()) {
            if (at === goal) return true;
            if (seen.has(at)) continue;
            seen.add(at);
            for (const [f, to] of moves) if (f === at) stack.push(to);
          }
          return false;
        };
        const want: string[] = [];
        for (let i = 0; i < n; i++) {
          if (read.has(i)) continue;
          const leads = moves.some(([f]) => f === i);
          if (!leads || reaches(i, i)) want.push(`p${String(i)}`);
        }
        expect(reported(lines.join("\n")), lines.join("; ")).toEqual(want.sort());
      }),
      { seed: SEED, numRuns: 40 },
    );
  });

  test("for any chain of moves, only its end is reported, and only when nothing awaits it", () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 6 }), fc.boolean(), (length, awaited) => {
        const lines = ["const p0 = save()"];
        for (let i = 1; i <= length; i++) lines.push(`const p${String(i)} = p${String(i - 1)}`);
        lines.push(awaited ? `await p${String(length)}` : `use(typeof p${String(length)})`);
        expect(reported(lines.join("\n"))).toEqual(awaited ? [] : [`p${String(length)}`]);
      }),
      { seed: SEED, numRuns: 12 },
    );
  });
});
