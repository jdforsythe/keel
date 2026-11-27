// Spec: k.sim, clause "A browser bundle of a module that imports `createCtx` from `@keel/ctx` and calls `createCtx({})` is at least 1,000 bytes smaller, minified, than the same module with `import '@keel/ctx/sim'` added, and a built app's client entry does not import `@keel/ctx/sim`."
// Seed 1337 (no generated inputs). The size half is asserted in packages/ctx/conformance/sim-entry-bundle.test.ts; this file builds an app for a `client` deployable with the real binary (evaluating-fixture.ts) and reads every built file.
// ASSUMPTION (spec silent): "does not import `@keel/ctx/sim`" is no built `.js`, `.mjs` or `.html` file under `dist/` holding the text `@keel/ctx/sim`; a bundler inlines the entry, so the clause's other face is that no built file holds `NetStep`'s sim-only twin: not asserted (no string names the simulation's code).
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
      for (const f of built) expect(readFileSync(f, "utf8"), f).not.toContain("@keel/ctx/sim");
    },
    SLOW,
  );
});
