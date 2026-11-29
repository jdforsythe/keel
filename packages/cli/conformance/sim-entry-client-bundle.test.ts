// Spec: k.sim, clause "A browser bundle of a module that imports `createCtx` from `@keel/ctx` and calls `createCtx({})` is at least 1,000 bytes smaller, minified, than the same module with `import '@keel/ctx/sim'` added, and a built app's client entry does not import `@keel/ctx/sim`."
// Seed 1337 (no generated inputs). The size half is asserted in packages/ctx/conformance/sim-entry-bundle.test.ts; this file builds an app for a `client` deployable with the real binary (evaluating-fixture.ts) and reads every built file.
// k.sim, Entry "Where the mode is `sim` (given, or the default under `KEEL_TEST=1`) and the entry was never evaluated, `createCtx` throws E1609, `sim ctx without its entry: import '@keel/ctx/sim'`, and never falls back to a real ctx."
// ASSUMPTION (spec silent): "does not import `@keel/ctx/sim`" is no built `.js`, `.mjs` or `.html` file under `dist/` naming the specifier `@keel/ctx/sim` outside E1609's message, which `createCtx` of `@keel/ctx` carries (Entry): an import, static or dynamic, names it, and a bundler that inlined the entry leaves its specifier in a module comment or id; that the inlined sim code itself is absent is the size half (packages/ctx/conformance/sim-entry-bundle.test.ts), since no text the spec gives names the simulation's code.
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { testTime } from "@keel/tooling/test-time";
import { afterAll, describe, expect, test } from "vitest";
import { keel, makeFixture, removeFixture } from "./evaluating-fixture.ts";

const SLOW = testTime(240_000);
const made: string[] = [];
afterAll(() => {
  for (const d of made) removeFixture(d);
});
/** E1609's message, the one text naming the entry that `@keel/ctx` itself holds (k.sim Entry), in each quoting a bundler may give it. */
const E1609 = "sim ctx without its entry: import '@keel/ctx/sim'";
const withoutMessage = (text: string): string =>
  [E1609, E1609.replaceAll("'", "\\'"), E1609.replaceAll("'", "\\u0027")].reduce((t, m) => t.replaceAll(m, ""), text);
const filesUnder = (dir: string): string[] =>
  readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? filesUnder(p) : [p];
  });

describe("k.sim Entry: a built app's client entry carries no simulation", () => {
  test(
    "a built app's client entry does not import `@keel/ctx/sim`",
    () => {
      const dir = makeFixture("client", {});
      made.push(dir);
      const r = keel(dir, "build");
      expect(r.status, `${r.stdout.slice(0, 400)} ${r.stderr.slice(0, 400)}`).toBe(0);
      const built = filesUnder(join(dir, "dist")).filter((f) => /\.(m?js|html)$/.test(f));
      expect(built.length).toBeGreaterThan(0);
      for (const f of built) {
        const text = readFileSync(f, "utf8");
        expect(withoutMessage(text), f).not.toContain("@keel/ctx/sim");
        expect(text, f).not.toMatch(/\bimport\s*\(\s*["'`]@keel\/ctx\/sim["'`]|\bfrom\s*["'`]@keel\/ctx\/sim["'`]/);
      }
    },
    SLOW,
  );
});
