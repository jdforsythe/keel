// Spec: std.db, clause "On a file `sqlite(url)` has opened, after a second `node:sqlite` connection to that file runs `drop table keel_kv`, the storage's `get('k')` rejects with a defect whose `cause` is `db.failed` with `data` `{ driver: 'sqlite', op: 'get', class: 'sqlite', errcode: 1 }`."
// Seed: n/a (no generated input; the clause fixes the key `k`).
// Assumption: "`cause` is `db.failed`" reads the cause's `code` (a `KeelError`, k.errors); the defect is judged by `isDefect` (k.defects Tests).
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { pathToFileURL } from "node:url";
import { isDefect } from "@keel/schema";
import { sqlite } from "@keel/std-db/sqlite";
import { expect, test } from "vitest";
import { closeStorage, removeDir, tempDir } from "./fixtures.ts";

const field = (v: unknown, k: string): unknown => (typeof v === "object" && v !== null ? Reflect.get(v, k) : undefined);

test("On a file `sqlite(url)` has opened, after a second `node:sqlite` connection to that file runs `drop table keel_kv`, the storage's `get('k')` rejects with a defect whose `cause` is `db.failed` with `data` `{ driver: 'sqlite', op: 'get', class: 'sqlite', errcode: 1 }`.", async () => {
  const dir = tempDir();
  try {
    const file = join(dir, "keel.sqlite");
    const storage = await sqlite(pathToFileURL(file));
    try {
      const other = new DatabaseSync(file);
      try {
        other.exec("drop table keel_kv");
      } finally {
        other.close();
      }
      const caught: unknown = await storage.get("k").then(
        () => "resolved",
        (e: unknown) => e,
      );
      expect(caught).not.toBe("resolved");
      expect(isDefect(caught)).toBe(true);
      const cause = field(caught, "cause");
      expect(field(cause, "code")).toBe("db.failed");
      expect(field(cause, "data")).toStrictEqual({ driver: "sqlite", op: "get", class: "sqlite", errcode: 1 });
    } finally {
      await closeStorage(storage);
    }
  } finally {
    removeDir(dir);
  }
});
