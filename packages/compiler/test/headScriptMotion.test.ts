// The first-paint script's motion half and when an app's code ships it (k.motion Choice). Property seed: 1337.
import fs from "node:fs";
import path from "node:path";
import { runInNewContext } from "node:vm";
import { fixedTime } from "@keel/tooling/test-time";
import { tempDir } from "@keel/tooling/test-tmp";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { SCHEME_SCRIPT } from "../src/internal/SCHEME_SCRIPT.ts";
import { offersScheme } from "../src/internal/offersScheme.ts";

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

/** A project folder holding `tokens.ts` with `body`, `@keel/*` linked. */
const project = (body: string): string => {
  const packages = path.dirname(
    fs.realpathSync(path.join(import.meta.dirname, "..", "node_modules", "@keel", "schema")),
  );
  const root = tempDir(".tmp-paint-", import.meta.dirname);
  fs.mkdirSync(path.join(root, "node_modules", "@keel"), { recursive: true });
  for (const p of fs.readdirSync(packages))
    if (fs.existsSync(path.join(packages, p, "package.json")))
      fs.symlinkSync(path.join(packages, p), path.join(root, "node_modules", "@keel", p));
  fs.writeFileSync(
    path.join(root, "tokens.ts"),
    `import { defineTokens } from "@keel/ui/tokens";\nexport const tokens = defineTokens(${body});\n`,
  );
  return root;
};

describe("when a client deployable ships it", () => {
  it(
    "ships wherever the tokens hold a motion, keyframes or view token, whatever the code calls",
    { timeout: fixedTime(60_000) },
    async () => {
      const cases: [string, boolean][] = [
        ['{ color: { fg: "#111111" } }', false],
        ['{ color: { fg: "#111111" }, motion: { fast: "120ms" } }', true],
        ['{ motion: { lift: { full: "200ms", reduced: "100ms" } } }', true],
        ['{ opacity: { 0: "0" }, keyframes: { fade: { from: { opacity: "0" } } } }', true],
      ];
      for (const [body, ships] of cases) {
        const root = project(body);
        try {
          expect(await offersScheme(root), body).toBe(ships);
        } finally {
          fs.rmSync(root, { recursive: true, force: true });
        }
      }
    },
  );
});
