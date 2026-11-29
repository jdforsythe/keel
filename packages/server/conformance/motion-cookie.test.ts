// @vitest-environment happy-dom
// Spec: k.motion, clause "A `createApp` document request with `Cookie: keel-motion=reduce` answers `<html` carrying `data-k-motion=\"reduce\"`; with `keel-motion=full`, or none, without it."
// Seed: 1337 (property over cookie values other than `reduce`).
// Assumed: the app is built as scheme-cookie.test.ts builds one (a one-route contract, `createApp` in `dev` mode over a sim ctx); the artifacts folder holds no `schemes.json`, so the attribute is the motion cookie's alone.
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createCtx } from "@keel/ctx";
import { manifest } from "@keel/router";
import { contract } from "@keel/router/contract";
import { createApp, topology } from "@keel/server";
import { Text } from "@keel/ui";
import fc from "fast-check";
import { afterAll, describe, expect, test } from "vitest";

const SEED = 1337;
const dirs: string[] = [];
afterAll(() => {
  for (const d of dirs) rmSync(d, { recursive: true, force: true });
});
const build = async () => {
  const dir = mkdtempSync(join(tmpdir(), "keel-motion-"));
  dirs.push(dir);
  const c = contract("app", { "app.home": { path: "/" } });
  return createApp({
    topology: topology({ web: { modules: ["app"], adapter: "node" } }),
    routes: manifest(c, { "app.home": { component: () => Text({ id: "t", children: "x" }) } }),
    ctx: createCtx({ mode: "sim", seed: SEED }),
    mode: "dev",
    artifacts: dir,
  });
};
const attr = async (cookie: string | undefined): Promise<string | null> => {
  const app = await build();
  const res = await app.fetch(new Request("http://localhost/", { headers: cookie === undefined ? {} : { cookie } }));
  return new DOMParser().parseFromString(await res.text(), "text/html").documentElement.getAttribute("data-k-motion");
};

describe("k.ctx Motion: the keel-motion cookie on a document request", () => {
  test('`Cookie: keel-motion=reduce` answers `<html` carrying `data-k-motion="reduce"`', async () => {
    expect(await attr("keel-motion=reduce")).toBe("reduce");
  });

  test("`keel-motion=full`, or no cookie, answers without it", async () => {
    expect(await attr("keel-motion=full")).toBeNull();
    expect(await attr(undefined)).toBeNull();
  });

  test("any other cookie value answers without it (property)", async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.stringMatching(/^[a-z]{1,8}$/).filter((v) => v !== "reduce"),
        async (v) => {
          expect(await attr(`keel-motion=${v}`)).toBeNull();
        },
      ),
      { seed: SEED, numRuns: 10 },
    );
  });
});
