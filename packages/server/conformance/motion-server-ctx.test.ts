// @vitest-environment happy-dom
// k.motion, Choice: "On a server `motion()`, given the ctx a `node` document's page renders with, reads the request's `keel-motion`, a `node` document writes `data-k-motion` from it"
// Seed: 1337 (property over cookie values other than `reduce`).
// Built as motion-cookie.test.ts builds its app (a one-route contract, `createApp` in `dev` mode over a sim ctx, no `schemes.json`). The page component takes
// the ctx it renders with as its second argument (k.component) and writes `appearance(ctx).motion()` as its text, so the document shows what `motion()` read.
// Assumed: a `keel-motion` value other than `reduce` reads as `system`, the one other value `motion()` has.
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Ctx } from "@keel/ctx";
import { createCtx } from "@keel/ctx";
import { manifest } from "@keel/router";
import { contract } from "@keel/router/contract";
import { createApp, topology } from "@keel/server";
import { Text, appearance } from "@keel/ui";
import fc from "fast-check";
import { afterAll, describe, expect, test } from "vitest";

const SEED = 1337;
const dirs: string[] = [];
afterAll(() => {
  for (const d of dirs) rmSync(d, { recursive: true, force: true });
});
const Page = (_props: unknown, ctx: Ctx) => Text({ id: "m", children: appearance(ctx).motion() });
const read = async (cookie: string | undefined): Promise<{ text: string; attr: string | null }> => {
  const dir = mkdtempSync(join(tmpdir(), "keel-motion-ctx-"));
  dirs.push(dir);
  const c = contract("app", { "app.home": { path: "/" } });
  const app = await createApp({
    topology: topology({ web: { modules: ["app"], adapter: "node" } }),
    routes: manifest(c, { "app.home": { component: Page } }),
    ctx: createCtx({ mode: "sim", seed: SEED }),
    mode: "dev",
    artifacts: dir,
  });
  const res = await app.fetch(new Request("http://localhost/", { headers: cookie === undefined ? {} : { cookie } }));
  const doc = new DOMParser().parseFromString(await res.text(), "text/html");
  return { text: doc.getElementById("m")?.textContent ?? "", attr: doc.documentElement.getAttribute("data-k-motion") };
};

describe("k.motion Choice: motion() on a server reads the request's keel-motion", () => {
  test('a page rendering `appearance(ctx).motion()` with the ctx it renders with gives `reduce` for `Cookie: keel-motion=reduce`, and the document carries `data-k-motion="reduce"`', async () => {
    expect(await read("keel-motion=reduce")).toEqual({ text: "reduce", attr: "reduce" });
  });

  test("with no cookie it gives `system` and the document has no `data-k-motion`", async () => {
    expect(await read(undefined)).toEqual({ text: "system", attr: null });
  });

  test("with any other `keel-motion` value it gives `system` (property)", async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.stringMatching(/^[a-z]{1,8}$/).filter((v) => v !== "reduce"),
        async (v) => {
          expect((await read(`keel-motion=${v}`)).text).toBe("system");
        },
      ),
      { seed: SEED, numRuns: 10 },
    );
  });

  test("two requests through one app each read their own cookie", async () => {
    const dir = mkdtempSync(join(tmpdir(), "keel-motion-ctx-"));
    dirs.push(dir);
    const c = contract("app", { "app.home": { path: "/" } });
    const app = await createApp({
      topology: topology({ web: { modules: ["app"], adapter: "node" } }),
      routes: manifest(c, { "app.home": { component: Page } }),
      ctx: createCtx({ mode: "sim", seed: SEED }),
      mode: "dev",
      artifacts: dir,
    });
    const text = async (cookie?: string) => {
      const res = await app.fetch(
        new Request("http://localhost/", { headers: cookie === undefined ? {} : { cookie } }),
      );
      return new DOMParser().parseFromString(await res.text(), "text/html").getElementById("m")?.textContent ?? "";
    };
    expect(await text("keel-motion=reduce")).toBe("reduce");
    expect(await text()).toBe("system");
    expect(await text("keel-motion=reduce")).toBe("reduce");
  });
});
