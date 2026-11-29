// k.errors Floating promises (E1456) over generated statement forms. Seed 1337.
// A statement is built from a leaf (a promise, or a value that is none) wrapped in the forms the rule sees through
// (parentheses, `void`, a comma operand, a branch of `?:`, `&&`, `||`, `??`); it is one E1456 per floating leaf, none
// when every leaf is awaited, stored where it is read, given where its type keeps it, chained by `.then(f, g)` or
// `.catch(g)`, or no promise. In an `async` body the
// fix applies and leaves no E1456.
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { applyFix } from "../conformance/E1258-support.ts";
import { check } from "../src/index.ts";

// The fixture's `settle` reads `kept`: a stored promise is a place whose outcome something reads (k.stored).
const SEED = 1337;
const PATH = "modules/m/a.ts";
const HEAD = `declare const save: () => Promise<void>
declare const like: () => PromiseLike<number>
declare const n: () => number
declare const g: (v: unknown) => void
declare const h: (e: unknown) => void
declare const keep: (p: Promise<void>) => void
let kept: Promise<void> | undefined
export const settle = async (): Promise<void> => {
  await kept
}
`;

/** A leaf: its text, and whether it floats as a statement. */
type Leaf = { readonly text: string; readonly floats: boolean };
const floating: fc.Arbitrary<Leaf> = fc.constantFrom(
  { text: "save()", floats: true },
  { text: "like()", floats: true },
  { text: "save().then(g)", floats: true },
  { text: "save().catch(h).then(g)", floats: false },
  { text: "save().finally(() => g(1))", floats: true },
);
const clean: fc.Arbitrary<Leaf> = fc.constantFrom(
  { text: "n()", floats: false },
  { text: "keep(save())", floats: false },
  { text: "(kept = save())", floats: false },
  { text: "save().then(g, h)", floats: false },
  { text: "save().catch(h)", floats: false },
  { text: "save().then(g, h).finally(() => g(1))", floats: false },
  { text: "x", floats: false },
);

/** A statement form over leaves: its text and the leaves it is made of, in source order. */
type Form = { readonly text: string; readonly leaves: readonly Leaf[] };
const form: fc.Arbitrary<Form> = fc.letrec<{ form: Form }>((tie) => ({
  form: fc.oneof(
    { depthSize: "small", withCrossShrink: true },
    fc.oneof(floating, clean).map((l) => ({ text: l.text, leaves: [l] })),
    tie("form").map((f) => ({ text: `(${f.text})`, leaves: f.leaves })),
    tie("form").map((f) => ({ text: `void (${f.text})`, leaves: f.leaves })),
    fc
      .tuple(tie("form"), tie("form"), fc.constantFrom("&&", "||", "??", ","))
      .map(([a, b, op]) => ({ text: `(${a.text}) ${op} (${b.text})`, leaves: [...a.leaves, ...b.leaves] })),
    fc
      .tuple(tie("form"), tie("form"))
      .map(([a, b]) => ({ text: `x ? (${a.text}) : (${b.text})`, leaves: [...a.leaves, ...b.leaves] })),
  ),
})).form;

const e1456 = (source: string) => check([{ path: PATH, source }], {}).diagnostics.filter((d) => d.code === "E1456");
const inAsync = (stmt: string): string => `${HEAD}export async function f(x: boolean) {\n  ${stmt}\n}\n`;
const inPlain = (stmt: string): string => `${HEAD}export function f(x: boolean) {\n  ${stmt}\n}\n`;

describe("E1456 over generated statement forms", () => {
  it("a statement is one E1456 per floating leaf; a fix only in an async body, on its first", () => {
    fc.assert(
      fc.property(form, fc.boolean(), (f, async) => {
        const ds = e1456(async ? inAsync(f.text) : inPlain(f.text));
        const want = f.leaves.filter((l) => l.floats).length;
        expect(ds).toHaveLength(want);
        // A fix only in an async body, at most one, and only where `await` reaches every floating promise.
        expect(ds.filter((d) => d.fix !== undefined).length).toBeLessThanOrEqual(async && want > 0 ? 1 : 0);
        for (const d of ds) expect(d.message).toBe("promise not awaited, returned or passed on");
      }),
      { seed: SEED, numRuns: 40 },
    );
  });

  it("the async body's fix, where offered, makes a statement that leaves no E1456", () => {
    fc.assert(
      fc.property(form, (f) => {
        const src = inAsync(f.text);
        const fix = e1456(src).find((d) => d.fix !== undefined)?.fix;
        if (fix === undefined) return;
        const patched = applyFix([{ path: PATH, source: src }], fix)[0]?.source ?? "";
        expect(patched).toContain("await ");
        expect(e1456(patched)).toEqual([]);
      }),
      { seed: SEED, numRuns: 30 },
    );
  });

  it("an async function as an argument is one E1456 where the parameter's function type drops a promise, none where it keeps one", () => {
    const ret = fc.constantFrom(
      { type: "void", drops: true },
      { type: "number", drops: true },
      { type: "void | Promise<void>", drops: false },
      { type: "Promise<unknown>", drops: false },
      // `unknown` in a parameter type declared in a file E1456 reads (this one) counts as dropping.
      { type: "unknown", drops: true },
      { type: "PromiseLike<void> | undefined", drops: false },
    );
    const given = fc.constantFrom("async () => {}", "save", "() => save()", "async function () {}");
    // An async generator returns an iterator, not a promise: given anywhere, it is no E1456.
    const generator = `${HEAD}declare const each: (f: () => void) => void\nexport function k() {\n  each(async function* () {})\n}\n`;
    expect(e1456(generator)).toEqual([]);
    // A listener: an overload whose parameter is a union of a function and a one-method object drops the promise,
    // whatever overload is picked; a parameter returning `any` with no such overload does not.
    const listener = `${HEAD}type L = ((e: Event) => void) | { handleEvent(e: Event): void }\ndeclare const on: { (t: "click", f: (e: MouseEvent) => any): void; (t: string, f: L): void }\nexport function k() {\n  on("click", async () => {})\n}\n`;
    expect(e1456(listener)).toHaveLength(1);
    const anyOnly = `${HEAD}declare const on: (t: string, f: (e: Event) => any) => void\nexport function k() {\n  on("click", async () => {})\n}\n`;
    expect(e1456(anyOnly)).toEqual([]);
    // A microtask's callback drops what it returns: an async one is the same floating promise.
    expect(e1456(`${HEAD}export function k() {\n  queueMicrotask(async () => {})\n}\n`)).toHaveLength(1);
    fc.assert(
      fc.property(ret, given, fc.boolean(), (r, fn, optional) => {
        const param = optional ? `f?: () => ${r.type}` : `f: () => ${r.type}`;
        const src = `${HEAD}declare const run: (${param}) => void\nexport function k() {\n  run(${fn})\n}\n`;
        const ds = e1456(src);
        expect(ds).toHaveLength(r.drops ? 1 : 0);
        for (const d of ds)
          expect(d.message).toBe(
            "async function given where its promise is dropped: await the calls, or take a Handler",
          );
      }),
      { seed: SEED, numRuns: 30 },
    );
  });
});
