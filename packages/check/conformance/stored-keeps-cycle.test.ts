// k.stored Keeps "types naming each other keep what any one keeps".
// k.given Parameters "a parameter whose written type is an object type declared in a file E1456 reads (an interface, …) is a place for each property, through such object types (none entered twice on the way, one declaration's five deep at most), whose type is a promise, a `Result` or a union with one. It is read by a use that reaches that property (`b.r`, …) standing in a reading position, or by the parameter itself, … standing in position 3, 4 or 5." and "A parameter with no read is reported at its name: … E1453 `Result parameter not read: read its error or return it, or take only what is read`".
// k.stored Reads: "an argument whose parameter is `unknown` or `any`" reads nothing, so `use(w)` is no read; a use of a place is not reported as lost (k.given Lost), the parameter is reported at its name.
// Seed 1337 (SEED of stored-support.ts) for the property. The shape that failed: A { b: B; c: C }, B { a: A; c: C; r: Result }, C { b: B }
// (T1 -> {T2, T0}, T2 -> {T1, T0}, T0 -> {T2}, the `Result` only in T2), reached through `Wrap { c: C }`.
// Each case over a cycle carries a `testTime` bound: what it covers is that the walk ends. The type pass is on.
import { testTime } from "@keel/tooling/test-time";
import fc from "fast-check";
import { describe, test } from "vitest";
import { R, RESULT_PARAMETER, SEED, expectDiags, expectNone, proj, top, want } from "./stored-support.ts";

const DECLS = ["interface A { b: B; c: C }", `interface B { a: A; c: C; r: ${R} }`, "interface C { b: B }"].join("\n");
const NAMES = ["A", "B", "C"] as const;
const param = (k: number): string => `export function p${k}(x${k}: ${NAMES[k]}): void {\n  use(x${k})\n}`;

const ORDERS: readonly (readonly number[])[] = [
  [0, 1, 2],
  [0, 2, 1],
  [1, 0, 2],
  [1, 2, 0],
  [2, 0, 1],
  [2, 1, 0],
];

describe("k.stored Keeps: types naming each other keep what any one keeps (three types)", () => {
  for (const order of ORDERS) {
    test(
      `with A { b: B; c: C }, B { a: A; c: C; r: Result } and C { b: B } naming each other, a parameter of each, declared in the order ${order.map((k) => NAMES[k]).join(", ")}, with only \`use\`, is one E1453 at its name, k.given's parameter message`,
      () => {
        const src = top(`${DECLS}\n${order.map(param).join("\n")}`);
        expectDiags(
          proj(src),
          [0, 1, 2].map((k) => want("E1453", `x${k}: ${NAMES[k]}`, RESULT_PARAMETER)),
        );
      },
      testTime(120_000),
    );
  }
});

// What reads every `Result` that `Wrap`'s property `c` reaches, none type entered twice: `A` reaches it by `c.b.r` and by `c.c.b.r`
// (a place for each property, k.given Parameters), `B` by `c.r`, `C` by `c.b.r`; a ternary's branches are both returned.
const PATHS = { A: "v.c.b.r.ok ? v.c.c.b.r : v.c.b.r", B: "v.c.r", C: "v.c.b.r" } as const;

describe("k.stored Keeps: three types naming each other, reached through a fourth", () => {
  for (const held of NAMES) {
    test(
      `with \`interface Wrap { c: ${held} }\`, \`function f(w: Wrap) { use(w) }\` is one E1453 at \`w\`, the parameter message, and \`function g(w: Wrap) { return w.${PATHS[held]} }\`, which reads every Result reached, is none`,
      () => {
        const src = top(
          `${DECLS}\ninterface Wrap { c: ${held} }\nexport function f(w: Wrap): void {\n  use(w)\n}\nexport function g(v: Wrap) {\n  return ${PATHS[held]}\n}`,
        );
        expectDiags(proj(src), [want("E1453", "w: Wrap", RESULT_PARAMETER)]);
      },
      testTime(120_000),
    );

    test(
      `with \`interface Wrap { c: ${held} }\`, a parameter read through \`${PATHS[held]}\`, every Result reached, is none`,
      () => {
        const src = top(
          `${DECLS}\ninterface Wrap { c: ${held} }\nexport function g(v: Wrap) {\n  return ${PATHS[held]}\n}`,
        );
        expectNone(proj(src));
      },
      testTime(120_000),
    );
  }
});

interface Graph {
  n: number;
  edges: readonly (readonly number[])[];
  holds: readonly boolean[];
  declOrder: readonly number[];
  askOrder: readonly number[];
}

/** The nodes from which a holder is reached by a path of at most `n` nodes: every path in `n` nodes is within five when `n` is at most five. */
const reaching = (g: Graph): boolean[] => {
  let now = g.holds.slice();
  for (let i = 0; i < g.n; i++) now = now.map((v, k) => v || (g.edges[k] ?? []).some((j) => now[j] === true));
  return now;
};

const source = (g: Graph): string => {
  const decls = g.declOrder.map((k) => {
    const members = (g.edges[k] ?? []).map((j) => `n${j}: I${j}`);
    if (g.holds[k] === true) members.push(`r: ${R}`);
    return `interface I${k} { ${members.join("; ")} }`;
  });
  const fns = g.askOrder.map((k) => `export function p${k}(x${k}: I${k}): void {\n  use(x${k})\n}`);
  return top([...decls, ...fns].join("\n"));
};

describe("k.stored Keeps: the law of a cycle, over any small graph of interfaces", () => {
  test(
    "for any graph of three to five interfaces, a parameter typed by one is one E1453 when it reaches an interface with a `Result` property, whatever the order of declaring and of asking, and none when none holds one",
    () => {
      const graph = fc.integer({ min: 3, max: 5 }).chain((n) => {
        const ids = Array.from({ length: n }, (_, k) => k);
        return fc.record({
          n: fc.constant(n),
          edges: fc.tuple(...ids.map(() => fc.uniqueArray(fc.integer({ min: 0, max: n - 1 }), { maxLength: n }))),
          holds: fc.tuple(...ids.map(() => fc.boolean())),
          declOrder: fc.shuffledSubarray(ids, { minLength: n, maxLength: n }),
          askOrder: fc.shuffledSubarray(ids, { minLength: n, maxLength: n }),
        });
      });
      fc.assert(
        fc.property(graph, (g) => {
          const reach = reaching(g);
          const label = `edges ${JSON.stringify(g.edges)}, holds ${JSON.stringify(g.holds)}, declared ${g.declOrder.join(",")}, asked ${g.askOrder.join(",")}`;
          const wants = reach.flatMap((v, k) => (v ? [want("E1453", `x${k}: I${k}`, RESULT_PARAMETER)] : []));
          expectDiags(proj(source(g)), wants, label);
        }),
        { seed: SEED, numRuns: 8 },
      );
    },
    // Covers eight walks over graphs of three to five interfaces, cycles among them: each ends with the verdict of reach.
    testTime(8 * 120_000),
  );
});
