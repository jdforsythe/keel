// std.postgres Modes: a `pglite:` folder that does not open rejects to the caller that asked for it (the cache's
// eviction branch observes the rejection only to forget it), and the next call for that URL opens anew. Seed 1337.
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { testTime } from "@keel/tooling/test-time";
import { tempDir } from "@keel/tooling/test-tmp";
import { afterAll, expect, test } from "vitest";
import { engineFor } from "../src/server/internal/engineFor.server.ts";

const dir = tempDir("keel-failed-open-");
afterAll(() => rmSync(dir, { recursive: true, force: true }));

test(
  "a folder that is a file: each engineFor of its URL rejects to its caller, and no unhandled rejection is left",
  async () => {
    const file = join(dir, "not-a-folder");
    writeFileSync(file, "x");
    const url = `pglite:${file}`;
    const reasons: unknown[] = [];
    const note = (r: unknown): void => {
      reasons.push(r);
    };
    process.on("unhandledRejection", note);
    try {
      const first = engineFor(url);
      await expect(first).rejects.toBeDefined();
      // Forgotten: the next call is a new open, not the cached rejection.
      const second = engineFor(url);
      expect(second).not.toBe(first);
      await expect(second).rejects.toBeDefined();
      await new Promise<void>((r) => setImmediate(r));
      expect(reasons).toEqual([]);
    } finally {
      process.off("unhandledRejection", note);
    }
  },
  testTime(60_000),
);
