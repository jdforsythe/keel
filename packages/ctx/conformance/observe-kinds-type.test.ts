// Spec: k.ctx, clause "`observe(ctx, ['nav'], (e) => e.href)` compiles and its `fn` gets only `nav` events; `observe(ctx, [], fn)` does not compile."
// Type-level clauses are `expectTypeOf` assertions (no suppression comments, per owner-type.test.ts); `observe(ctx, [], fn)` not compiling is asserted as `readonly []` not being assignable to `observe`'s `kinds` parameter.
// Seed 1337 (the property below).
import { type CtxEvent, createCtx, observe } from "@keel/ctx";
import { report } from "@keel/ctx/internal";
import fc from "fast-check";
import { describe, expect, expectTypeOf, test } from "vitest";

const SEED = 1337;
type Nav = Extract<CtxEvent, { kind: "nav" }>;
type Kinds = Parameters<typeof observe>[1];
const nav = (href: string): CtxEvent => ({
  kind: "nav",
  href,
  route: { id: href, path: href, params: {}, search: {}, schemas: {} },
});

describe("k.ctx Observers: `kinds` is a non-empty array of event kinds, or `'*'`", () => {
  test("`observe(ctx, ['nav'], (e) => e.href)` compiles and its `fn` gets only `nav` events", () => {
    const ctx = createCtx({ mode: "sim", seed: SEED });
    const hrefs: string[] = [];
    observe(ctx, ["nav"], (e) => {
      expectTypeOf(e).toEqualTypeOf<Nav>();
      hrefs.push(e.href);
    });
    report(ctx, nav("/a"));
    report(ctx, { kind: "fire", id: "x", event: { type: "click" } });
    report(ctx, { kind: "error", error: { code: "test.e", message: "m", data: null } });
    report(ctx, nav("/b"));
    expect(hrefs).toEqual(["/a", "/b"]);
  });

  test("`observe(ctx, [], fn)` does not compile: an empty array is not a `kinds`", () => {
    expectTypeOf<readonly []>().not.toMatchTypeOf<Kinds>();
    expectTypeOf<[]>().not.toMatchTypeOf<Kinds>();
    expectTypeOf<["nav"]>().toMatchTypeOf<Kinds>();
    expectTypeOf<"*">().toMatchTypeOf<Kinds>();
  });

  test("for any generated non-empty set of kinds, `fn` gets exactly the events of those kinds, in order, and `'*'` gets every one", () => {
    type K = "nav" | "error";
    const kinds = fc.tuple(fc.constantFrom<K>("nav", "error"), fc.array(fc.constantFrom<K>("nav", "error")));
    fc.assert(
      fc.property(kinds, fc.array(fc.constantFrom<K>("nav", "error"), { maxLength: 8 }), ([head, tail], stream) => {
        const ctx = createCtx({ mode: "sim", seed: SEED });
        const want = new Set<K>([head, ...tail]);
        const got: string[] = [];
        const all: string[] = [];
        observe(ctx, [head, ...tail], (e) => got.push(e.kind));
        observe(ctx, "*", (e) => all.push(e.kind));
        for (const k of stream) {
          report(ctx, k === "nav" ? nav("/") : { kind: "error", error: { code: "test.e", message: "m", data: null } });
        }
        expect(got).toEqual(stream.filter((k) => want.has(k)));
        expect(all).toEqual(stream);
      }),
      { seed: SEED, numRuns: 30 },
    );
  });
});
