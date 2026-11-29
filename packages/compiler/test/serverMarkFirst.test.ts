// k.reactive Tasks: both generated server entries mark the process a server before any app module evaluates. Every
// app module (topology, routes, runners, identity) is a dynamic `import()` in the entry's body, which runs after its
// static imports, so the mark (`markServer()`, the first statement after the static imports) precedes them all.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { tempDir } from "@keel/tooling/test-tmp";
import { afterAll, describe, expect, it } from "vitest";
import { devEntryCode } from "../src/internal/devEntryCode.ts";
import { serverEntryCode } from "../src/internal/serverEntryCode.ts";

const root = tempDir("keel-mark-");
fs.mkdirSync(path.join(root, "modules", "app"), { recursive: true });
fs.writeFileSync(path.join(root, "modules", "app", "routes.ts"), "export const routes = {}\n");
fs.writeFileSync(path.join(root, "modules", "app", "runners.server.ts"), "export const runners = []\n");
afterAll(() => fs.rmSync(root, { recursive: true, force: true }));

/** The line index of the first `markServer()` call and of the first dynamic import. */
const order = (code: string) => {
  const lines = code.split("\n");
  return {
    mark: lines.findIndex((l) => l.includes("markServer();")),
    firstImport: lines.findIndex((l) => l.includes("await import(")),
  };
};

describe("the server entries mark the process first", () => {
  it("the production entry of a node deployable calls markServer before any dynamic import", () => {
    const { mark, firstImport } = order(serverEntryCode(root, "web", ["app"]));
    expect(mark).toBeGreaterThanOrEqual(0);
    expect(mark).toBeLessThan(firstImport);
  });

  it("a static deployable's build entry, never served, does not mark the process", () => {
    expect(serverEntryCode(root, "web", ["app"], "file", {}, "static")).not.toContain("markServer");
  });

  it("keel dev's server module calls markServer before any dynamic import", () => {
    const code = devEntryCode(root, { web: { modules: ["app"], adapter: "node" } });
    const { mark, firstImport } = order(code);
    expect(mark).toBeGreaterThanOrEqual(0);
    expect(mark).toBeLessThan(firstImport);
  });
});
