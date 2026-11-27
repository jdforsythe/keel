// k.task, At evaluation "A `task` call runs as its module evaluates when it is in a statement of the module's top level, a class's static block or static field, or a top-level `await`'s operand, or in the body of a function evaluation reaches, a body being its own statements and not those of functions nested in it, which count only when evaluation reaches them in turn."
// k.task, At evaluation "... an imported function, class or getter so called, followed into its declaring file in the project or a library to any depth through static imports ... Such a call is E1209 at check in a file a build evaluates: a server-only file (k.boundary), a deployable's `routes.ts` of any target, or a file any of them imports, an import counting unless it is type-only (`import type`, or every specifier `type`): a side-effect `import './boot.ts'` evaluates `boot.ts`'s top level and counts"
// Seed 1337 (the import-form property). The type pass is on. `topology.ts` lists module `m` on a `node` deployable; `modules/m/routes.ts` and `modules/m/shared.ts` are the file a build evaluates and the file it imports.
// ASSUMPTION (spec silent on the position): "E1209 at check" is the path and the line and column of the `task(` call, in the file that holds it.
// ASSUMPTION (spec silent): `import {} from './boot.ts'`, an import of a name nothing uses, and `import * as ns` of a module unused count as imports: "every import except a type-only one counts" names no use.
import { check } from "@keel/check";
import fc from "fast-check";
import { describe, expect, test } from "vitest";
import { topologyOf } from "./boundary-support.ts";
import { CHECK_CASE_BOUND } from "./check-time.ts";
import { type Files, manifestFile } from "./module-support.ts";
import { SEED } from "./support.ts";

const file = (path: string, source: string): Files[number] => ({ path, source });
const HEAD =
  "import { task } from '@keel/reactive'\nimport type { Ctx } from '@keel/ctx'\ndeclare const ctx: Ctx\ndeclare const work: (signal: AbortSignal) => Promise<unknown>\n";
const e1209 = (files: Files) => check(files, {}).diagnostics.filter((d) => d.code === "E1209");
const at = (source: string, needle: string): { line: number; col: number } => {
  const lines = source.split("\n");
  const line = lines.findIndex((l) => l.includes(needle));
  return { line: line + 1, col: (lines[line] ?? "").indexOf(needle) + 1 };
};
const base = (routes: string, extra: Files): Files => [
  topologyOf({ web: { modules: ["m"], adapter: "node" } }),
  manifestFile({ id: "m" }),
  file("modules/m/routes.ts", routes),
  ...extra,
];
/** `body` as `modules/m/shared.ts`, imported by value from `routes.ts`. */
const shared = (body: string): Files =>
  base("import { marker } from './shared.ts'\nexport const routes = marker\n", [
    file("modules/m/shared.ts", `${HEAD}export const marker = 1\n${body}`),
  ]);

describe("k.task At evaluation: a function body is its own statements, and a nested function counts only when evaluation reaches it", () => {
  const NONE: readonly (readonly [string, string])[] = [
    [
      "a function declared in a called function and never called",
      "function outer() { function inner() { task(ctx, work) } }\nouter()\n",
    ],
    [
      "an arrow bound in a called function and never called",
      "function outer() { const f = () => { task(ctx, work) }\n  return 1 }\nouter()\n",
    ],
    [
      "a closure the called function returns and nothing calls",
      "function outer() { return () => task(ctx, work) }\nouter()\n",
    ],
    [
      "a method of a class declared in a called function and never called",
      "function outer() { class K { m() { task(ctx, work) } } }\nouter()\n",
    ],
    [
      "a function nested two deep, the outer one called",
      "function a() { function b() { function c() { task(ctx, work) } c() } }\na()\n",
    ],
    ["an uncalled function that holds an IIFE", "function outer() { (() => task(ctx, work))() }\n"],
  ];
  for (const [name, body] of NONE) {
    test(
      `${name} is none: \`${body.split("\n")[0]}\``,
      () => {
        expect(e1209(shared(body)), body).toEqual([]);
      },
      CHECK_CASE_BOUND,
    );
  }

  const ONE: readonly (readonly [string, string])[] = [
    [
      "a nested function the called function calls",
      "function outer() { function inner() { task(ctx, work) }\n  inner() }\nouter()\n",
    ],
    [
      "a nested arrow the called function calls",
      "function outer() { const f = () => { task(ctx, work) }\n  f() }\nouter()\n",
    ],
    ["a nested IIFE in the called function", "function outer() { (() => { task(ctx, work) })() }\nouter()\n"],
    [
      "a function given as an argument to a call the called function makes",
      "function outer() { [1].forEach(() => { task(ctx, work) }) }\nouter()\n",
    ],
    [
      "a function nested two deep, each called in turn",
      "function a() { function b() { function c() { task(ctx, work) } c() } b() }\na()\n",
    ],
    [
      "the called function's own statement beside an uncalled nested function",
      "function outer() { function inner() { work(new AbortController().signal) }\n  task(ctx, work) }\nouter()\n",
    ],
  ];
  for (const [name, body] of ONE) {
    test(
      `${name} is one E1209 at the \`task\` call: \`${body.split("\n")[0]}\``,
      () => {
        const src = `${HEAD}export const marker = 1\n${body}`;
        const d = e1209(shared(body));
        expect(d, body).toHaveLength(1);
        expect(d[0]?.path).toBe("modules/m/shared.ts");
        expect({ line: d[0]?.line, col: d[0]?.col }).toEqual(at(src, "task(ctx, work)"));
      },
      CHECK_CASE_BOUND,
    );
  }

  test(
    "for any generated depth of nesting, a `task` in the innermost function is one E1209 when each level is called and none when the call chain breaks at any level",
    () => {
      fc.assert(
        fc.property(fc.integer({ min: 1, max: 5 }), fc.integer({ min: 0, max: 5 }), (depth, breakAt) => {
          // `f<k>` is declared in the body of `f<k-1>` (the module's top level for k = 0) and called there unless `k` is `breakAt`
          const gen = (k: number): string => {
            if (k === depth) return "task(ctx, work)";
            return `function f${String(k)}() { ${gen(k + 1)} }\n${k === breakAt ? "" : `f${String(k)}()`}`;
          };
          const body = `${gen(0)}\n`;
          expect(e1209(shared(body)).length, body).toBe(breakAt >= depth ? 1 : 0);
        }),
        { seed: SEED, numRuns: 30 },
      );
    },
    CHECK_CASE_BOUND,
  );
});

describe("k.task At evaluation: every import except a type-only one counts", () => {
  const BOOT = `${HEAD}task(ctx, work)\nexport type T = number\nexport const v = 1\n`;
  const withBoot = (routes: string): Files => base(routes, [file("modules/m/boot.ts", BOOT)]);
  const COUNTED: readonly (readonly [string, string])[] = [
    ["a bare `import './boot.ts'`", "import './boot.ts'\nexport const routes = 1\n"],
    ["an empty `import {} from './boot.ts'`", "import {} from './boot.ts'\nexport const routes = 1\n"],
    ["an import of a name nothing uses", "import { v } from './boot.ts'\nexport const routes = 1\n"],
    ["an import of a name used", "import { v } from './boot.ts'\nexport const routes = v\n"],
    ["a namespace import nothing uses", "import * as boot from './boot.ts'\nexport const routes = 1\n"],
    [
      "a default-style import of a module with named exports only, unused",
      "import boot from './boot.ts'\nexport const routes = 1\n",
    ],
    [
      "an import with one value specifier and one `type` specifier",
      "import { type T, v } from './boot.ts'\nexport const routes = 1\n",
    ],
    [
      "an import of a type beside a bare side-effect import of the same file",
      "import type { T } from './boot.ts'\nimport './boot.ts'\nexport const routes = 1\n",
    ],
  ];
  for (const [name, routes] of COUNTED) {
    test(
      `${name} counts: \`boot.ts\`'s top-level \`task\` is one E1209 at the call in \`boot.ts\``,
      () => {
        const d = e1209(withBoot(routes));
        expect(d, routes).toHaveLength(1);
        expect(d[0]?.path).toBe("modules/m/boot.ts");
        expect({ line: d[0]?.line, col: d[0]?.col }).toEqual(at(BOOT, "task(ctx, work)"));
      },
      CHECK_CASE_BOUND,
    );
  }

  const TYPE_ONLY: readonly (readonly [string, string])[] = [
    ["`import type { T }`", "import type { T } from './boot.ts'\nexport const routes: T = 1\n"],
    ["`import type * as boot`", "import type * as boot from './boot.ts'\nexport const routes: boot.T = 1\n"],
    ["`import { type T }`, every specifier `type`", "import { type T } from './boot.ts'\nexport const routes: T = 1\n"],
    [
      "`import { type T, type U }`, every specifier `type`",
      "import { type T, type T as U } from './boot.ts'\nexport const routes: U = 1\n",
    ],
  ];
  for (const [name, routes] of TYPE_ONLY) {
    test(
      `${name} is type-only and does not count: \`boot.ts\`'s top-level \`task\` is none`,
      () => {
        expect(e1209(withBoot(routes)), routes).toEqual([]);
      },
      CHECK_CASE_BOUND,
    );
  }

  test(
    "a bare `import './boot.ts'` reached through a chain of imports of any generated depth counts, and a chain broken by one type-only hop does not",
    () => {
      fc.assert(
        fc.property(
          fc.integer({ min: 0, max: 4 }),
          fc.option(fc.integer({ min: 0, max: 4 }), { nil: undefined }),
          (hops, typeAt) => {
            const names = ["shared", ...Array.from({ length: hops }, (_, i) => `hop${String(i)}`)];
            const chain: Files = names.map((n, i) => {
              const next = i + 1 < names.length ? `./${names[i + 1]}.ts` : "./boot.ts";
              const broken = typeAt !== undefined && typeAt === i;
              return file(
                `modules/m/${n}.ts`,
                broken
                  ? `import type { T } from '${next}'\nexport type U = T\n`
                  : `import '${next}'\nexport const marker = 1\n`,
              );
            });
            const files = base("import './shared.ts'\nexport const routes = 1\n", [
              ...chain,
              file("modules/m/boot.ts", BOOT),
            ]);
            const broken = typeAt !== undefined && typeAt < names.length;
            expect(e1209(files).length, `${names.join(">")} type-only at ${String(typeAt)}`).toBe(broken ? 0 : 1);
          },
        ),
        { seed: SEED, numRuns: 20 },
      );
    },
    CHECK_CASE_BOUND,
  );
});
