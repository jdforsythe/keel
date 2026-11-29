// Spec: k.stored, clause "With `const ps: Promise<void>[] = []` and `el.addEventListener('click', () => { ps.push(save()) })`, each of these readers leaves one E1456 at `ps`: `const settled = async () => { await Promise.all(ps) }` with `use(typeof settled)`; that `settled` with `use(settled)`; `use(typeof (async () => { await Promise.all(ps) }))`; `const hooks = { settled: async () => { await Promise.all(ps) } }` with `use(hooks)`; `async function settle() { await Promise.all(ps); await settle() }` never called elsewhere."
// Spec: k.stored, clause "With those two statements, each of these readers leaves none: that `settled` with `await settled()`; with `const run = settled` and `await run()`; with `export const settled`; with `on2(el, 'blur', settled)`, `on2` declared `(el: Element, type: string, f: Handler) => void`; and `hooks` with `await hooks.settled()`."
// k.stored Used functions "A read counts in the function that declares its place, a module's top level for a module's name, or in a used function inside it."
// Each refusal is at a place with uses (`ps.push`): k.stored Refusals' `promise stored, never awaited: await it, return it or give it to an owner`.
// Seed 1337 (the property below). The type pass is on. The two statements and each reader are the top-level statements of `modules/m/a.ts`, so `export const settled` is written as the clause writes it; `Handler` is `@keel/runtime-dom`'s.
// The whole list of E1456 and E1453 is asserted: a reader that is not used adds no diagnostic of its own.
import fc from "fast-check";
import { describe, test } from "vitest";
import { CHECK_CASE_BOUND } from "./check-time.ts";
import { SEED, STORED, TAKEN, expectDiags, expectNone, proj, top, want } from "./stored-support.ts";

const TWO = "const ps: Promise<void>[] = []\nel.addEventListener('click', () => { ps.push(save()) })\n";
const SETTLED = "const settled = async () => { await Promise.all(ps) }";
const HOOKS = "const hooks = { settled: async () => { await Promise.all(ps) } }";
const ON2 =
  "import type { Handler } from '@keel/runtime-dom'\ndeclare const on2: (el: Element, type: string, f: Handler) => void\n";
const AT_PS = "ps: Promise<void>[]";

const NOT_USED: readonly (readonly [string, string])[] = [
  [
    "`const settled = async () => { await Promise.all(ps) }` with `use(typeof settled)`",
    `${SETTLED}\nuse(typeof settled)`,
  ],
  ["that `settled` with `use(settled)`", `${SETTLED}\nuse(settled)`],
  ["`use(typeof (async () => { await Promise.all(ps) }))`", "use(typeof (async () => { await Promise.all(ps) }))"],
  ["`const hooks = { settled: async () => { await Promise.all(ps) } }` with `use(hooks)`", `${HOOKS}\nuse(hooks)`],
  [
    "`async function settle() { await Promise.all(ps); await settle() }` never called elsewhere",
    "async function settle() { await Promise.all(ps); await settle() }",
  ],
];
const USED: readonly (readonly [string, string, string])[] = [
  ["that `settled` with `await settled()`", `${SETTLED}\nawait settled()`, ""],
  ["with `const run = settled` and `await run()`", `${SETTLED}\nconst run = settled\nawait run()`, ""],
  ["with `export const settled`", `export ${SETTLED}`, ""],
  [
    "with `on2(el, 'blur', settled)`, `on2` declared `(el: Element, type: string, f: Handler) => void`",
    `${SETTLED}\non2(el, 'blur', settled)`,
    ON2,
  ],
  ["`hooks` with `await hooks.settled()`", `${HOOKS}\nawait hooks.settled()`, ""],
];

describe("k.stored Used functions: a read counts only in a function that is used", () => {
  for (const [name, reader] of NOT_USED) {
    test(
      `with \`const ps: Promise<void>[] = []\` and \`el.addEventListener('click', () => { ps.push(save()) })\`, ${name} leaves one E1456 at \`ps\``,
      () => {
        expectDiags(proj(top(`${TWO}${reader}`)), [want("E1456", AT_PS, STORED)]);
      },
      CHECK_CASE_BOUND,
    );
  }

  for (const [name, reader, head] of USED) {
    test(
      `with those two statements, ${name} leaves none`,
      () => {
        expectNone(proj(top(`${TWO}${reader}`, head)));
      },
      CHECK_CASE_BOUND,
    );
  }

  test(
    "for any generated names of the place and its reader, the reader under `typeof` or given to `unknown` leaves one E1456 at the place, and the reader called leaves none",
    () => {
      const name = fc.stringMatching(/^[a-z]{3,8}$/).filter((n) => !TAKEN.includes(n));
      fc.assert(
        fc.property(name, name, fc.constantFrom("use(typeof READER)", "use(READER)"), (place, fn, unused) => {
          fc.pre(place !== fn);
          const two = `const ${place}: Promise<void>[] = []\nel.addEventListener('click', () => { ${place}.push(save()) })\n`;
          const reader = `const ${fn} = async () => { await Promise.all(${place}) }\n`;
          expectDiags(
            proj(top(`${two}${reader}${unused.replace("READER", fn)}`)),
            [want("E1456", `${place}: Promise<void>[]`, STORED)],
            `${place} ${fn} ${unused}`,
          );
          expectNone(proj(top(`${two}${reader}await ${fn}()`)), `${place} ${fn} called`);
        }),
        { seed: SEED, numRuns: 6 },
      );
    },
    CHECK_CASE_BOUND,
  );
});
