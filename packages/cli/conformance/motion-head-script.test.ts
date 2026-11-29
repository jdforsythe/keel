// k.motion, Choice: "On a server `motion()`, given the ctx a `node` document's page renders with, reads the request's `keel-motion`, a `node` document writes `data-k-motion` from it, and the head script (k.schemes First paint) sets it from the cookie, shipping also where a `set` call's argument is not an object literal leaving `motion` out, or the tokens hold `keyframes`, `view` or a motion pair."
// Seed: 1337 (no generated input: one spawned build per case, as scheme-static-script.test.ts spawns them).
// Needs a real browser: that the script sets `data-k-motion` from the `keel-motion` cookie before the body is parsed is packages/ui/conformance/motion-browser-head-script.test.ts; here the build is read for whether the `keel-scheme` script is in the head, and the script's bytes counted.
// ASSUMED: the fixture is staticTree's project (static-support.ts) with one scheme (`brandTokens`) so that nothing else ships the script; a `set` call is `appearance(ctx).set(arg)` in a file `modules/s/pick.ts` that the page imports; a "motion pair" is a `motion` token `{ full, reduced }`.
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { afterAll, beforeAll, expect, test } from "vitest";
import { type Run, type Tree, cleanup, keel, materialize } from "./compat-support.ts";
import { SLOW, staticTree } from "./static-support.ts";

const tokensFile = (extra: string): string =>
  `import { defineTokens } from "@keel/ui/tokens";\nimport { brandTokens } from "@keel/ui/brand";\nexport const tokens = defineTokens({ ...brandTokens${extra === "" ? "" : `, ${extra}`} });\n`;
const pickFile = (call: string): string =>
  `import type { Ctx } from "@keel/ctx";\nimport { appearance } from "@keel/ui";\nexport const pick = (ctx: Ctx, arg: { scheme?: "light" | "dark"; motion?: "system" | "reduce" }) => ${call};\n`;

const base = staticTree("none");
const withPick = (call: string): Tree => ({
  ...base,
  "tokens.ts": tokensFile(""),
  "modules/s/pick.ts": pickFile(call),
  "modules/s/Page.tsx": (base["modules/s/Page.tsx"] ?? "")
    .replace("import { Box,", "import { pick } from './pick.ts'\nimport { Box,")
    .replace("onClick={() => undefined}", "onClick={() => void pick}"),
});
const CASES: Record<string, { tree: Tree; ships: boolean }> = {
  "no motion in the tokens and no `set`": { tree: { ...base, "tokens.ts": tokensFile("") }, ships: false },
  "tokens holding `keyframes`": {
    tree: {
      ...base,
      "tokens.ts": tokensFile(`opacity: { 0: "0", 1: "1" }, keyframes: { fade: { from: { opacity: "0" } } }`),
    },
    ships: true,
  },
  "tokens holding `view`": {
    tree: {
      ...base,
      "tokens.ts": tokensFile(
        `ease: { out: "cubic-bezier(0.2, 0, 0, 1)" }, view: { share: { duration: "fast", ease: "out" } }`,
      ),
    },
    ships: true,
  },
  "tokens holding a motion pair": {
    tree: {
      ...base,
      "tokens.ts": tokensFile(`motion: { ...brandTokens.motion, lift: { full: "200ms", reduced: "100ms" } }`),
    },
    ships: true,
  },
  "a `set` call whose argument is not an object literal": { tree: withPick("appearance(ctx).set(arg)"), ships: true },
  "a `set` call whose object literal names `motion`": {
    tree: withPick("appearance(ctx).set({ motion: arg.motion ?? 'reduce' })"),
    ships: true,
  },
  "a `set` call whose object literal leaves `motion` out": {
    tree: withPick("appearance(ctx).set({ scheme: arg.scheme ?? 'dark' })"),
    ships: false,
  },
};
const dirs = new Map<string, string>();
const runs = new Map<string, Run>();
beforeAll(() => {
  for (const [name, c] of Object.entries(CASES)) dirs.set(name, materialize(c.tree));
}, SLOW);
afterAll(() => {
  for (const d of dirs.values()) cleanup(d);
});

const head = (html: string): string => /<head[^>]*>([\s\S]*?)<\/head>/.exec(html)?.[1] ?? "";
for (const [name, c] of Object.entries(CASES)) {
  test(
    `\`keel build\` of a \`static\` deployable with one scheme and ${name} ${c.ships ? "writes" : "does not write"} the \`keel-scheme\` script in the head`,
    () => {
      const dir = dirs.get(name) ?? "";
      const run = keel(dir, ["build"]);
      runs.set(dir, run);
      expect(run.status).toBe(0);
      const out = join(dir, "dist", "site");
      const h = head(readFileSync(join(out, "index.html"), "utf8"));
      const m = /<script src="(\/assets\/keel-scheme-[^"]+\.js)"><\/script>/.exec(h);
      if (c.ships) {
        expect(m, "a keel-scheme script in the head").not.toBeNull();
        const file = join(out, m?.[1] ?? "");
        expect(existsSync(file)).toBe(true);
        expect(statSync(file).size).toBeLessThanOrEqual(300);
        expect(readFileSync(file, "utf8")).toContain("keel-motion");
      } else {
        expect(m).toBeNull();
        const assets = join(out, "assets");
        expect((existsSync(assets) ? readdirSync(assets) : []).filter((f) => f.startsWith("keel-scheme"))).toEqual([]);
      }
    },
    SLOW,
  );
}
