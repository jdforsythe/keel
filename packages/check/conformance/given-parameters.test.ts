// Spec: k.given, clause "`function count(running: Set<Promise<void>>) { return running.size }` is one E1456 at `running`, message `promise parameter never awaited: await it or return it, or take only what is read`; `function add(ps: Promise<void>[], p: Promise<void>): void { ps.push(p) }` is one E1456 at its parameter `ps` and none at `p`, and `add(qs, save())` with `qs` awaited later by `await Promise.all(qs)` is none at the call."
// Spec: k.given, clause "`const sink = (_b: { r: Result<number, KeelError<'m.t', null>> }) => {}` is one E1453 at `_b`, message `Result parameter not read: read its error or return it, or take only what is read`, and `sink({ r: rr() })` is none at the call; `const show = (b: { r: Result<number, KeelError<'m.t', null>> }) => (b.r.ok ? null : b.r.error)` and `const pass = (b: { r: Result<number, KeelError<'m.t', null>> }) => next(b)`, `next` typed to take that object, are none."
// Spec: k.given, clause "In `modules/m/Child.tsx`, `function Child(props: { p: Promise<void>; label: string }) { return <Text>{props.label}</Text> }` is one E1456 at `props`; a `Child` that runs `task(ctx, () => props.p)` is none, and `<Child p={save()} label=\"a\" />` in `modules/m/Page.tsx` is none at the attribute in both cases."
// Spec: k.given, clause "`function unwrapOr(r: Result<number, KeelError<'m.t', null>>, d: number) { return r.ok ? r.value : d }` is one E1453 at `r`."
// k.given Parameters "a parameter whose written type is direct is a place"; "A parameter with no read is reported at its name".
// k.given Parameters "a parameter whose written type is an object type declared in a file E1456 reads (an interface, an alias, a class, a type written in place; a component's props among them) is a place for each property, through such object types (none entered twice on the way, one declaration's five deep at most), whose type is a promise, a `Result` or a union with one. It is read by a use that reaches that property (`b.r`, a destructured `{ r }`) standing in a reading position, or by the parameter itself, or a part of it that still holds the property, standing in position 3, 4 or 5."
// k.given Not held "a parameter's carrier property past Parameters' bound: a type that names itself or grows as it expands has no last level;"
// Reading: with `interface A { b: B; r: R }` and `interface B { a: A }`, a parameter `a: A` has one place, `a.r` (`a.b.a` enters `A` again), and `b: B` one, `b.a.r`: a parameter with no read is one diagnostic at its name, and one read of that property leaves none. `interface Box<T> { v: T }` nested five deep in a parameter's type holds a place, six deep none.
// Seed 1337 (the property below). The type pass is on. Fixtures are top-level statements of `modules/m/a.ts` after the declarations of stored-support.ts; the component is `modules/m/Child.tsx` beside `modules/m/Page.tsx`, `Text` from `@keel/ui`, `task` from `@keel/reactive`, `Ctx` from `@keel/ctx`.
// The whole list of E1456 and E1453 of the project is asserted, so "none at the call" and "none at the attribute" are no diagnostic in the calling file at all.
import { testTime } from "@keel/tooling/test-time";
import fc from "fast-check";
import { describe, test } from "vitest";
import { CHECK_CASE_BOUND } from "./check-time.ts";
import {
  type Files,
  PARAMETER,
  R,
  RESULT_PARAMETER,
  SEED,
  TAKEN,
  expectDiags,
  expectNone,
  file,
  manifest,
  proj,
  top,
  want,
} from "./stored-support.ts";

const B = `{ r: ${R} }`;
const CHILD = "modules/m/Child.tsx";
const PAGE = file(
  "modules/m/Page.tsx",
  "import { Child } from './Child.tsx'\ndeclare const save: () => Promise<void>\nexport function Page() {\n  return <Child p={save()} label=\"a\" />\n}\n",
);
const UNREAD_CHILD =
  "import { Text } from '@keel/ui'\nexport function Child(props: { p: Promise<void>; label: string }) {\n  return <Text>{props.label}</Text>\n}\n";
const TASK_CHILD =
  "import { task } from '@keel/reactive'\nimport type { Ctx } from '@keel/ctx'\nimport { Text } from '@keel/ui'\nexport function Child(props: { p: Promise<void>; label: string }, ctx: Ctx) {\n  task(ctx, () => props.p)\n  return <Text>{props.label}</Text>\n}\n";
/** The page first, the component last, so a `Want` reads the component. */
const component = (child: string): Files => [manifest(), PAGE, file(CHILD, child)];

describe("k.given Parameters: where check reads the code that took a carrier, that code is held to read it", () => {
  test(
    `\`function count(running: Set<Promise<void>>) { return running.size }\` is one E1456 at \`running\`, message \`${PARAMETER}\``,
    () => {
      expectDiags(proj(top("function count(running: Set<Promise<void>>) { return running.size }")), [
        want("E1456", "running: Set", PARAMETER),
      ]);
    },
    CHECK_CASE_BOUND,
  );

  test(
    "`function add(ps: Promise<void>[], p: Promise<void>): void { ps.push(p) }` is one E1456 at its parameter `ps` and none at `p`, and `add(qs, save())` with `qs` awaited later by `await Promise.all(qs)` is none at the call",
    () => {
      const source = top(
        "function add(ps: Promise<void>[], p: Promise<void>): void { ps.push(p) }\nconst qs: Promise<void>[] = []\nadd(qs, save())\nawait Promise.all(qs)",
      );
      expectDiags(proj(source), [want("E1456", "ps: Promise<void>[], p", PARAMETER)]);
    },
    CHECK_CASE_BOUND,
  );

  test(
    `\`const sink = (_b: { r: Result<number, KeelError<'m.t', null>> }) => {}\` is one E1453 at \`_b\`, message \`${RESULT_PARAMETER}\`, and \`sink({ r: rr() })\` is none at the call`,
    () => {
      expectDiags(proj(top(`const sink = (_b: ${B}) => {}\nsink({ r: rr() })`)), [
        want("E1453", "_b: {", RESULT_PARAMETER),
      ]);
    },
    CHECK_CASE_BOUND,
  );

  test(
    "`const show = (b: { r: Result<number, KeelError<'m.t', null>> }) => (b.r.ok ? null : b.r.error)` and `const pass = (b: { r: Result<number, KeelError<'m.t', null>> }) => next(b)`, `next` typed to take that object, are none",
    () => {
      expectNone(proj(top(`export const show = (b: ${B}) => (b.r.ok ? null : b.r.error)`)), "show");
      expectNone(
        proj(top(`export const pass = (b: ${B}) => next(b)`, `declare const next: (b: ${B}) => void\n`)),
        "pass",
      );
    },
    CHECK_CASE_BOUND,
  );

  test(
    'in `modules/m/Child.tsx`, `function Child(props: { p: Promise<void>; label: string }) { return <Text>{props.label}</Text> }` is one E1456 at `props`, and `<Child p={save()} label="a" />` in `modules/m/Page.tsx` is none at the attribute',
    () => {
      expectDiags(component(UNREAD_CHILD), [want("E1456", "props: {", PARAMETER)]);
    },
    CHECK_CASE_BOUND,
  );

  test(
    'a `Child` that runs `task(ctx, () => props.p)` is none, and `<Child p={save()} label="a" />` in `modules/m/Page.tsx` is none at the attribute',
    () => {
      expectNone(component(TASK_CHILD));
    },
    CHECK_CASE_BOUND,
  );

  test(
    "`function unwrapOr(r: Result<number, KeelError<'m.t', null>>, d: number) { return r.ok ? r.value : d }` is one E1453 at `r`",
    () => {
      expectDiags(proj(top(`function unwrapOr(r: ${R}, d: number) { return r.ok ? r.value : d }`)), [
        want("E1453", `r: ${R}, d`, RESULT_PARAMETER),
      ]);
    },
    CHECK_CASE_BOUND,
  );

  test(
    "for any generated parameter name and any generated written type that is direct, a parameter read only through its size or `typeof` is one E1456 at its name with the parameter's message, and awaited or returned is none",
    () => {
      const name = fc.stringMatching(/^[a-z]{3,8}$/).filter((n) => !TAKEN.includes(n) && n !== "count");
      const TYPES: readonly (readonly [string, string, string])[] = [
        ["Set<Promise<void>>", "P.size", "await Promise.all(P)"],
        ["Promise<void>[]", "P.length", "await Promise.all(P)"],
        ["Map<string, Promise<void>>", "P.size", "await Promise.all(P.values())"],
        ["Promise<void>", "typeof P", "await P"],
      ];
      fc.assert(
        fc.property(name, fc.constantFrom(...TYPES), (p, [type, blind, read]) => {
          const on = (text: string): string => text.split(/\bP\b/).join(p);
          expectDiags(
            proj(top(`export function count(${p}: ${type}) { return ${on(blind)} }`)),
            [want("E1456", `${p}: ${type}`, PARAMETER)],
            `${p}: ${type}`,
          );
          expectNone(proj(top(`export async function count(${p}: ${type}) { ${on(read)} }`)), `${p}: ${type} read`);
          expectNone(proj(top(`export function count(${p}: ${type}) { return ${p} }`)), `${p}: ${type} returned`);
        }),
        { seed: SEED, numRuns: 6 },
      );
    },
    CHECK_CASE_BOUND,
  );

  const CYCLE = `interface A { b: B; r: ${R} }\ninterface B { a: A }\n`;
  test(
    `a parameter whose type names itself through another, \`a: A\` with \`interface A { b: B; r: R }\` and \`interface B { a: A }\`, each property a place once (none entered twice on the way): \`use(a)\` alone is one E1453 at \`a\`, message \`${RESULT_PARAMETER}\`, and reading \`a.r.error\` is none`,
    () => {
      expectDiags(proj(top("export function p(a: A): void { use(a) }", CYCLE)), [
        want("E1453", "a: A)", RESULT_PARAMETER),
      ]);
      expectNone(proj(top("export function p(a: A) { return a.r.ok ? null : a.r.error }", CYCLE)), "a.r read");
    },
    // Covers the walk over a parameter's type that names itself through another: it ends.
    testTime(120_000),
  );

  test(
    `a parameter typed by the other type of that cycle, \`b: B\`: \`use(b)\` alone is one E1453 at \`b\`, message \`${RESULT_PARAMETER}\`, and reading \`b.a.r.error\` is none`,
    () => {
      expectDiags(proj(top("export function q(b: B): void { use(b) }", CYCLE)), [
        want("E1453", "b: B)", RESULT_PARAMETER),
      ]);
      expectNone(proj(top("export function q(b: B) { return b.a.r.ok ? null : b.a.r.error }", CYCLE)), "b.a.r read");
    },
    // Covers the walk over a parameter's type that names itself through another, entered at the other type: it ends.
    testTime(120_000),
  );

  const nested = (depth: number): string =>
    top(
      `export function p(t: ${"Box<".repeat(depth)}${R}${">".repeat(depth)}): void { use(t) }`,
      "interface Box<T> { v: T }\n",
    );
  test(
    `one declaration's five deep at most: \`t\` typed \`R\` inside five \`Box\`es, \`interface Box<T> { v: T }\`, with only \`use(t)\`, is one E1453 at \`t\`, message \`${RESULT_PARAMETER}\``,
    () => {
      expectDiags(proj(nested(5)), [want("E1453", "t: Box", RESULT_PARAMETER)]);
    },
    // Covers a walk five levels into one declaration's object types.
    testTime(120_000),
  );

  test(
    "k.given Not held, a parameter's carrier property past Parameters' bound: `t` typed `R` inside six `Box`es, with only `use(t)`, is no place: no E1453",
    () => {
      expectNone(proj(nested(6)));
    },
    // Covers a walk six levels into one declaration's object types: it ends at the bound.
    testTime(120_000),
  );
});
