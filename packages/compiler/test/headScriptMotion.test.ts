// The first-paint script's motion half and when an app's code ships it (k.motion Choice). Property seed: 1337.
import { runInNewContext } from "node:vm";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { SCHEME_SCRIPT } from "../src/internal/SCHEME_SCRIPT.ts";
import { setsMotion } from "../src/internal/setsMotion.ts";

const SEED = 1337;

/** The attributes the script sets on `<html>` for a `document.cookie` of `cookie`. */
const run = (cookie: string): Record<string, string> => {
  const set: Record<string, string> = {};
  const documentElement = {
    setAttribute: (k: string, v: string) => {
      set[k] = v;
    },
  };
  runInNewContext(SCHEME_SCRIPT, { document: { cookie, documentElement } });
  return set;
};

describe("the head script", () => {
  it("is at most 300 bytes and sets data-k-motion from keel-motion=reduce alone", () => {
    expect(Buffer.byteLength(SCHEME_SCRIPT)).toBeLessThanOrEqual(300);
    expect(run("a=1; keel-motion=reduce")).toEqual({ "data-k-motion": "reduce" });
    expect(run("keel-motion=reducex; xkeel-motion=reduce; keel-motion=full")).toEqual({});
    expect(run("keel-scheme=dark; keel-theme=calm; keel-motion=reduce")).toEqual({
      "data-k-scheme": "dark",
      "data-k-theme": "calm",
      "data-k-motion": "reduce",
    });
  });

  it("sets data-k-motion exactly when one cookie is keel-motion=reduce (property)", () => {
    const name = fc.constantFrom("a", "keel-motion", "keel-motionx", "xkeel-motion");
    const value = fc.constantFrom("reduce", "full", "", "reducex");
    fc.assert(
      fc.property(fc.array(fc.tuple(name, value), { maxLength: 5 }), (pairs) => {
        const cookie = pairs.map(([n, v]) => `${n}=${v}`).join("; ");
        const want = pairs.some(([n, v]) => n === "keel-motion" && v === "reduce");
        expect(run(cookie)["data-k-motion"] === "reduce").toBe(want);
      }),
      { seed: SEED },
    );
  });
});

describe("setsMotion", () => {
  it("counts a set with motion, a variable or a spread, and not one that leaves motion out", () => {
    expect(setsMotion('const a = appearance(ctx); a.set({ motion: "reduce" });')).toBe(true);
    expect(setsMotion("appearance(ctx).set(opts);")).toBe(true);
    expect(setsMotion("appearance(ctx).set({ ...opts, scheme: 'dark' });")).toBe(true);
    expect(setsMotion("appearance(ctx).set({ scheme: 'dark' }); n.set({ motion: 1 });")).toBe(true);
    expect(setsMotion("appearance(ctx).set({ scheme: 'dark', theme: { a: 1 }.a });")).toBe(false);
    expect(setsMotion("count.set(1);")).toBe(false);
    expect(setsMotion("const a = appearance(ctx); a.reset(x);")).toBe(false);
  });
});
