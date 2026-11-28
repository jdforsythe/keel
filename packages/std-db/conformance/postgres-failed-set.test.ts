// Spec: std.db, clause "On `postgres(url, { clientFactory })`, the pool passing each call to PGlite until the storage resolves and then rejecting each `query`, its own and its connected clients', with `{ code: '57P01' }`, the storage's `set('k', 'v')` rejects with a defect whose `cause` is `db.failed` with `data` `{ driver: 'postgres', op: 'set', class: '57', errcode: 0 }`; rejecting with `{ code: 'dup key jane@x.com' }`, the `data` is `{ driver: 'postgres', op: 'set', class: 'unknown', errcode: 0 }` and neither the defect's message nor its `cause` holds `jane@x.com`."
// Seed: n/a (no generated input; the clause fixes both rejections).
// Assumption: the pool is `pg` Pool-shaped (`query`, `connect`, `end`, a client's `query` and `release`), as fixtures.ts's PGlite pool; it is
// built here because the clause's pool turns to rejecting once `postgres(...)` resolves. "`cause` is `db.failed`" reads the cause's `code`.
// "Holds" is judged on the defect's `message` and on `util.inspect` of the cause with hidden properties and full depth, and its JSON text.
import { inspect } from "node:util";
import { PGlite } from "@electric-sql/pglite";
import { isDefect } from "@keel/schema";
import { postgres } from "@keel/std-db/postgres";
import { describe, expect, test } from "vitest";
import { closeStorage } from "./fixtures.ts";

interface PoolResult {
  readonly rows: readonly unknown[];
}
interface PoolClient {
  query(text: string, values?: readonly unknown[]): Promise<PoolResult>;
  release(): void;
}
interface Pool {
  query(text: string, values?: readonly unknown[]): Promise<PoolResult>;
  connect(): Promise<PoolClient>;
  end(): Promise<void>;
}

/** A pool over `db` passing each call through until `failWith.value` is set, then rejecting each `query`, its own and its clients', with it. */
function failingPool(db: PGlite, failWith: { value: unknown }): Pool {
  let tail: Promise<void> = Promise.resolve();
  const run = async (text: string, values?: readonly unknown[]): Promise<PoolResult> => {
    if (failWith.value !== undefined) return Promise.reject(failWith.value);
    const r = await db.query(text, values === undefined ? undefined : [...values]);
    return { rows: r.rows };
  };
  const connect = async (): Promise<PoolClient> => {
    let release: () => void = () => undefined;
    const held = new Promise<void>((r) => {
      release = r;
    });
    const turn = tail;
    tail = turn.then(() => held);
    await turn;
    return { query: run, release };
  };
  return {
    connect,
    query: async (text, values) => {
      if (failWith.value !== undefined) return Promise.reject(failWith.value);
      const c = await connect();
      try {
        return await c.query(text, values);
      } finally {
        c.release();
      }
    },
    end: async () => undefined,
  };
}

const field = (v: unknown, k: string): unknown => (typeof v === "object" && v !== null ? Reflect.get(v, k) : undefined);

async function setRejection(code: string): Promise<unknown> {
  const db = new PGlite();
  await db.waitReady;
  const failWith: { value: unknown } = { value: undefined };
  const pool = failingPool(db, failWith);
  try {
    const storage = await postgres(new URL("postgres://keel:keel@localhost:5432/keel"), { clientFactory: () => pool });
    failWith.value = { code };
    try {
      return await storage.set("k", "v").then(
        () => "resolved",
        (e: unknown) => e,
      );
    } finally {
      failWith.value = undefined;
      await closeStorage(storage);
    }
  } finally {
    await db.close();
  }
}

const CLAUSE =
  "On `postgres(url, { clientFactory })`, the pool passing each call to PGlite until the storage resolves and then rejecting each `query`, its own and its connected clients', with `{ code: '57P01' }`, the storage's `set('k', 'v')` rejects with a defect whose `cause` is `db.failed` with `data` `{ driver: 'postgres', op: 'set', class: '57', errcode: 0 }`; rejecting with `{ code: 'dup key jane@x.com' }`, the `data` is `{ driver: 'postgres', op: 'set', class: 'unknown', errcode: 0 }` and neither the defect's message nor its `cause` holds `jane@x.com`.";

describe("std.db postgres failed call", () => {
  test(CLAUSE, async () => {
    const first = await setRejection("57P01");
    expect(first).not.toBe("resolved");
    expect(isDefect(first)).toBe(true);
    const c1 = field(first, "cause");
    expect(field(c1, "code")).toBe("db.failed");
    expect(field(c1, "data")).toStrictEqual({ driver: "postgres", op: "set", class: "57", errcode: 0 });

    const second = await setRejection("dup key jane@x.com");
    expect(second).not.toBe("resolved");
    expect(isDefect(second)).toBe(true);
    const c2 = field(second, "cause");
    expect(field(c2, "code")).toBe("db.failed");
    expect(field(c2, "data")).toStrictEqual({ driver: "postgres", op: "set", class: "unknown", errcode: 0 });
    expect(String(field(second, "message"))).not.toContain("jane@x.com");
    expect(inspect(c2, { showHidden: true, depth: null })).not.toContain("jane@x.com");
    expect(JSON.stringify(c2) ?? "").not.toContain("jane@x.com");
  });
});
