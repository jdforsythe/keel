// k.failures Taking a failure (E1453 at a `Result` whose failure nothing reads) and Reading (a `code` compared with a
// literal or switched on), over generated binding names and branch forms. A failed branch that reads `r.error` (an
// argument, a return, a throw, a `code` compared or switched on) or hands `r` on is clean; one that reads only `r.ok`
// or `r.value`, or the error under `void`, is one E1453 at the binding's name. An `'error'` observer is judged by the
// same Reading. Seed 1337.
import { testTime } from "@keel/tooling/test-time";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { check } from "../src/index.ts";

const SEED = 1337;
const PATH = "modules/m/a.ts";
const MANIFEST = {
  path: "modules/m/module.ts",
  source: "import { module } from '@keel/compiler'\nexport default module({ id: 'm', deps: [], capabilities: [] })\n",
};
const HEAD = `import type { KeelError, Result } from '@keel/schema'
declare const load: () => Promise<Result<number, KeelError<'m.gone', null>>>
declare const use: (v: unknown) => void
`;
const RESERVED = new Set(["in", "do", "if", "for", "let", "new", "try", "var", "use", "load", "ok", "of"]);
const name = fc.stringMatching(/^[a-z]{1,6}$/).filter((s) => !RESERVED.has(s));

/** A failed branch over binding `r`, and whether it reads the failure. */
const branches = (r: string): readonly { readonly text: string; readonly reads: boolean }[] => [
  { text: `if (!${r}.ok) return ${r}`, reads: true },
  { text: `if (!${r}.ok) use(${r}.error)`, reads: true },
  { text: `if (!${r}.ok) throw ${r}.error`, reads: true },
  { text: `if (!${r}.ok && ${r}.error.code === 'm.gone') use(0)`, reads: true },
  { text: `if (!${r}.ok) switch (${r}.error.code) { default: use(0) }`, reads: true },
  { text: `use(${r})`, reads: true },
  { text: `if (${r}.ok) use(0)\n  return { ${r} }`, reads: true },
  { text: `if (${r}.ok) use(0)\n  return { got: ${r} }`, reads: true },
  { text: `if (${r}.ok) use(0)\n  return [${r}]`, reads: true },
  { text: `if (${r}.ok) use(0)\n  return { ...${r} }`, reads: true },
  { text: `if (${r}.ok) use(0)\n  const kept = { ${r} }`, reads: false },
  { text: `if (!${r}.ok) return`, reads: false },
  { text: `if (${r}.ok) use(${r}.value)`, reads: false },
  { text: `if (!${r}.ok) { void ${r}.error }`, reads: false },
  { text: `if (!${r}.ok && ${r}.error.code === other) use(0)`, reads: false },
];

const notRead = (source: string) =>
  check([MANIFEST, { path: PATH, source }], { types: true }).diagnostics.filter(
    (d) => d.code === "E1453" && d.message === "Result's failure not read: return r, or use r.error",
  );

describe("E1453 at a Result whose failure nothing reads", () => {
  it(
    "is one at the binding's name exactly when the branch reads neither `r.error` nor `r`",
    () => {
      fc.assert(
        fc.property(name, fc.nat({ max: 14 }), (r, i) => {
          const b = branches(r)[i];
          if (b === undefined) return;
          const body = `export async function f(other: string) {\n  const ${r} = await load()\n  ${b.text}\n}\n`;
          const found = notRead(`${HEAD}${body}`);
          expect(found, b.text).toHaveLength(b.reads ? 0 : 1);
          if (!b.reads) expect(found[0]?.line, b.text).toBe(5);
        }),
        { seed: SEED, numRuns: 45 },
      );
    },
    testTime(60_000),
  );

  it(
    "counts a shorthand property, a named property, an array element and a spread as handing `r` on when the literal is read",
    () => {
      for (const lit of ["{ r }", "{ r: r }", "[r]", "{ ...r }"]) {
        const body = `export async function f() {\n  const r = await load()\n  if (r.ok) use(r.value)\n  return ${lit}\n}\n`;
        expect(notRead(`${HEAD}${body}`), lit).toEqual([]);
        const kept = `export async function f() {\n  const r = await load()\n  if (r.ok) use(r.value)\n  const kept = ${lit}\n  use(1)\n}\n`;
        expect(notRead(`${HEAD}${kept}`), `${lit} unread`).toHaveLength(1);
      }
    },
    testTime(60_000),
  );
});
