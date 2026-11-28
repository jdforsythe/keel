// Spec: k.process, clause "A module `keel build` evaluates whose top level runs `drop(save())`, with `save` rejecting `Error('sekrit')` and `function drop(_x: unknown): void {}`, makes `keel build` exit 1 with one E1577 record on stdout whose message starts `uncaught rejection in work of route -: `; `sekrit` appears nowhere in its output."
// Seed 1337 (no generated inputs). Spawns the real binary over a temp project (evaluating-fixture.ts); every child is waited on to its exit.
// ASSUMPTION (spec silent): "one E1577 record on stdout" is one stdout line holding `E1577` in the compact format and one `diag` line with code E1577 under `--format=json`; "nowhere in its output" is neither stream; the command's other records may appear.
// ASSUMPTION (spec silent): `save` rejects with `Error('sekrit')` in a form `keel check` lets through to evaluation (k.errors E1451 refuses `throw` and a call of `Promise.reject` in app code): an `async` function in which `AbortSignal.abort(new Error('sekrit')).throwIfAborted()` throws that error, the platform's throw, no throwing built-in k.attempt lists (E1457). The module is `modules/app/boot.ts`, imported by `routes.ts`, so `keel build` evaluates it for each deployable adapter.
import { testTime } from "@keel/tooling/test-time";
import { afterAll, describe, expect, test } from "vitest";
import { type Adapter, keel, lines, makeFixture, removeFixture } from "./evaluating-fixture.ts";

const SLOW = testTime(240_000);
const SECRET = "sekrit";
const BOOT = `function drop(_x: unknown): void {}
const save = async (): Promise<void> => {
  AbortSignal.abort(new Error(${JSON.stringify(SECRET)})).throwIfAborted();
};
drop(save());
`;
const ROUTES = `import { manifest } from "@keel/router";
import { app } from "./app.contract.ts";
import "./boot.ts";
import Page from "./Home.tsx";
export const routes = manifest(app, { "app.home": { component: Page } });
`;
const made: string[] = [];
afterAll(() => {
  for (const d of made) removeFixture(d);
});
const fixtureFor = (adapter: Adapter): string => {
  const d = makeFixture(adapter, { "boot.ts": BOOT, "routes.ts": ROUTES });
  made.push(d);
  return d;
};

describe("k.process Stray rejections: `keel build` over code that leaves a rejection unhandled", () => {
  test(
    "a module `keel build` evaluates whose top level runs `drop(save())` makes `keel build` exit 1 with one E1577 record on stdout whose message starts `uncaught rejection in work of route -: `; `sekrit` appears nowhere in its output",
    () => {
      const r = keel(fixtureFor("node"), "build");
      expect(r.status, r.stderr).toBe(1);
      const records = lines(r.stdout).filter((l) => l.includes("E1577"));
      expect(records, r.stdout).toHaveLength(1);
      expect(records[0]).toContain("uncaught rejection in work of route -: ");
      expect(`${r.stdout}\n${r.stderr}`).not.toContain(SECRET);
      expect(lines(`${r.stdout}\n${r.stderr}`).filter((l) => /^\s+at /.test(l))).toEqual([]);
    },
    SLOW,
  );

  test(
    "`keel build --format=json` writes the record as one `diag` line with code E1577 on stdout, its message starting `uncaught rejection in work of route -: `, and exits 1",
    () => {
      const r = keel(fixtureFor("node"), "build", "--format=json");
      expect(r.status).toBe(1);
      const parsed = lines(r.stdout).map((l): unknown => JSON.parse(l));
      const diags = parsed.filter((x) => typeof x === "object" && x !== null && Reflect.get(x, "code") === "E1577");
      expect(diags).toHaveLength(1);
      expect(Reflect.get(diags[0] ?? {}, "kind")).toBe("diag");
      expect(String(Reflect.get(diags[0] ?? {}, "message"))).toMatch(/^uncaught rejection in work of route -: /);
      expect(`${r.stdout}\n${r.stderr}`).not.toContain(SECRET);
    },
    SLOW,
  );

  test(
    "for each deployable adapter, the same module makes `keel build` exit 1 with one E1577 record and no thrown text",
    () => {
      for (const adapter of ["static", "client"] as const) {
        const r = keel(fixtureFor(adapter), "build");
        expect(r.status, adapter).toBe(1);
        expect(
          lines(r.stdout).filter((l) => l.includes("E1577")),
          adapter,
        ).toHaveLength(1);
        expect(`${r.stdout}\n${r.stderr}`, adapter).not.toContain(SECRET);
      }
    },
    SLOW * 2,
  );
});
