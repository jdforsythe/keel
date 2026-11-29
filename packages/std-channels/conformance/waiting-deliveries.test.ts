// Spec: std.channels-limits, clause "Under sim, with a member stream open on a route whose `stores` creates store `s`, a `committed` report of 300 keys `keel.store.x.<n>` of stores not in `stores` calls `ctx.storage.get` for none of them; the stream does not end, and a publish answered after the report reaches it as `message`."
// Spec: std.channels-limits, clause "There, with the stored snapshot of `s` at head `h`, 300 `committed` reports naming `keel.store.s` and then a publish of `m` give the stream one `{ kind: 'saved', store: 's', head: h }` and then `{ kind: 'message', message: m }`."
// Spec: std.channels-limits, clause "Under sim, with A and B serving one route (std.channels, k.sim Replicas), a publish of `m` on B answered before an action on A saves `s` reaches a member stream open on B before that save's `saved`."
// Spec: std.channels-limits, clause "On a real ctx whose storage driver has a `watch` the test controls and whose `get` of `keel.store.s` rejects, a `committed` report naming `keel.store.s` ends each member stream of a route whose `stores` creates `s` with no `closed` event, and no `unhandledRejection` fires in the process."
// Seed 1337 (the property below).
// Reading: `s` is `chan.log`, a store the route's `stores` creates (replica-fixtures.ts); its key is `keel.store.chan.log` (Waiting deliveries: "`keel.store.<id>` is store `<id>`'s key").
// Reading: under sim a `committed` report reaches A's storage watch from a `commit` through `b.storage`, `b = replica(a)`, that resolves `true` and stores those keys (k.persist Watch); the stream is open on A. The 300 keys are one commit; the 300 reports naming `keel.store.chan.log` are 300 commits through `b.storage`, each storing the snapshot already there, so the head stays `h`.
// Reading: "calls `ctx.storage.get`" is observed by a spy on `a.storage.get`, the ctx's own storage object.
// Reading: on the real ctx `get` rejects for `keel.store.chan.log` from the moment the test reports it, so opening the streams and the actions before it read the store as usual; "ends" is the response body ending, and with no `closed` event the streams' events are exactly `[reset]`.
// Reading (the bound, Waiting deliveries "A stream holds at most 256 waiting deliveries: one more ends it with no `closed` event, as a drop"): a stream whose response body is not read takes no delivery but what the body's own buffer pulls, so 256 publishes to it leave at most 256 waiting and it does not end, and 300 leave more than 256 waiting and it ends. Where between 257 and 300 it ends rests on that buffer, which the spec does not state, so no count between is asserted.
// Not driven here, proven by the package's own test only: a read not settled within 5,000 ms on `ctx.clock`, and `member` and `currentUser()` running when the stream takes a delivery rather than when it is reported: which deliveries an unread body has taken rests on its buffer, so no outside test tells the two apart.
import type { StorageReport, StorageWrite } from "@keel/ctx";
import { createCtx } from "@keel/ctx";
import fc from "fast-check";
import { afterEach, expect, test, vi } from "vitest";
import { BASE, type Harness, type Stream, field, roomChannel, serve, settle, waitFor } from "./fixtures.ts";
import { type Pair, type Replica, SEED, headsOf, serveOn, serveReplicas } from "./replica-fixtures.ts";

const S = "chan.log";
const KEY = `keel.store.${S}`;

const pairs: Pair[] = [];
const apps: Replica[] = [];
afterEach(async () => {
  vi.restoreAllMocks();
  for (const p of pairs.splice(0)) await p.close();
  for (const a of apps.splice(0)) await a.close();
});
const pairOf = async (): Promise<Pair> => {
  const p = await serveReplicas();
  pairs.push(p);
  return p;
};
const isMessage = (e: unknown, text: string): boolean =>
  field(e, "kind") === "message" && field(field(e, "message"), "text") === text;
const publish = async (on: Replica, cookie: string, text: string): Promise<void> => {
  const res = await on.post(roomChannel.path, { message: { text } }, { cookie, search: "?room=r" });
  expect(res.status, "the publish is answered").toBe(200);
};

test("under sim, with a member stream open on a route whose `stores` creates store `s`, a `committed` report of 300 keys `keel.store.x.<n>` of stores not in `stores` calls `ctx.storage.get` for none of them; the stream does not end, and a publish answered after the report reaches it as `message`", async () => {
  const { a, b, A } = await pairOf();
  const cookie = await A.enroll();
  const st = await A.open("r", cookie);
  await waitFor(() => st.events.length >= 1);
  const get = vi.spyOn(a.storage, "get");
  const writes: StorageWrite[] = Array.from({ length: 300 }, (_, n) => ({
    key: `keel.store.x.${n}`,
    expect: null,
    value: "{}",
  }));
  expect(await b.storage.commit(writes), "the commit through the replica resolves true").toBe(true);
  await settle();
  expect(get.mock.calls.filter(([k]) => k.startsWith("keel.store.x.")).map(([k]) => k)).toEqual([]);
  expect(st.ended()).toBe(false);
  await publish(A, cookie, "after");
  await waitFor(() => st.events.some((e) => isMessage(e, "after")));
  expect(st.ended()).toBe(false);
  expect(st.events).toEqual([{ kind: "reset" }, { kind: "message", message: { text: "after" } }]);
  st.close();
});

test("there, with the stored snapshot of `s` at head `h`, 300 `committed` reports naming `keel.store.s` and then a publish of `m` give the stream one `{ kind: 'saved', store: 's', head: h }` and then `{ kind: 'message', message: m }`", async () => {
  const { b, A, B, headOf } = await pairOf();
  await B.act("bump");
  const h = await headOf(S);
  expect(h, "the snapshot of s has a head").toBeGreaterThan(0);
  const cookie = await A.enroll();
  const st = await A.open("r", cookie);
  await waitFor(() => st.events.length >= 1);
  const raw = await b.storage.get(KEY);
  expect(raw, "the snapshot of s is stored").not.toBeNull();
  for (let i = 0; i < 300; i++)
    expect(await b.storage.commit([{ key: KEY, expect: raw, ...(raw === null ? {} : { value: raw }) }])).toBe(true);
  await publish(A, cookie, "m");
  await waitFor(() => st.events.some((e) => isMessage(e, "m")));
  await settle();
  expect(st.events).toEqual([
    { kind: "reset" },
    { kind: "saved", store: S, head: h },
    { kind: "message", message: { text: "m" } },
  ]);
  st.close();
});

test("under sim, with A and B serving one route, a publish of `m` on B answered before an action on A saves `s` reaches a member stream open on B before that save's `saved`", async () => {
  await fc.assert(
    fc.asyncProperty(
      fc.hexaString({ minLength: 4, maxLength: 12 }),
      fc.integer({ min: 1, max: 3 }),
      async (m, saves) => {
        const { A, B, headOf } = await pairOf();
        const cookie = await B.enroll();
        const onB = await B.open("r", cookie);
        await waitFor(() => onB.events.length >= 1);
        for (let i = 0; i < saves; i++) {
          const text = `${m}.${i}`;
          await publish(B, cookie, text);
          await A.act("bump");
          const head = await headOf(S);
          await waitFor(() => headsOf(onB.events, S).includes(head));
          const message = onB.events.findIndex((e) => isMessage(e, text));
          const saved = onB.events.findIndex(
            (e) => field(e, "kind") === "saved" && field(e, "store") === S && field(e, "head") === head,
          );
          expect(message, `${text} reached the stream`).toBeGreaterThan(-1);
          expect(message, `${text} before the saved of head ${head}`).toBeLessThan(saved);
        }
        onB.close();
      },
    ),
    { seed: SEED, numRuns: 4 },
  );
});

/** A storage over a Map with a `watch` the test resolves and reports through; `get` of `failing` keys rejects. */
function watchedStorage() {
  const data = new Map<string, string>();
  const failing = new Set<string>();
  const ons: ((e: StorageReport) => void)[] = [];
  const storage = {
    get: (key: string) =>
      failing.has(key) ? Promise.reject(new Error(`read of ${key} failed`)) : Promise.resolve(data.get(key) ?? null),
    set: (key: string, value: string) => {
      data.set(key, value);
      return Promise.resolve();
    },
    read: (keys: readonly string[]) => Promise.resolve(keys.map((k) => data.get(k) ?? null)),
    commit: (writes: ReadonlyArray<StorageWrite>) => {
      if (writes.some((w) => (data.get(w.key) ?? null) !== w.expect)) return Promise.resolve(false);
      for (const w of writes) if (w.value !== undefined) data.set(w.key, w.value);
      return Promise.resolve(true);
    },
    watch: (on: (e: StorageReport) => void): Promise<() => void> => {
      ons.push(on);
      return Promise.resolve(() => undefined);
    },
  };
  return { storage, failing, ons };
}

test("on a real ctx whose storage driver has a `watch` the test controls and whose `get` of `keel.store.s` rejects, a `committed` report naming `keel.store.s` ends each member stream of a route whose `stores` creates `s` with no `closed` event, and no `unhandledRejection` fires in the process", async () => {
  const unhandled: unknown[] = [];
  const onUnhandled = (reason: unknown): void => {
    unhandled.push(reason);
  };
  process.on("unhandledRejection", onUnhandled);
  try {
    const w = watchedStorage();
    const ctx = createCtx({ mode: "real", drivers: { storage: w.storage } });
    const app = await serveOn(ctx);
    apps.push(app);
    const cookies = [await app.enroll(), await app.enroll()];
    const streams: Stream[] = [];
    for (const cookie of cookies) streams.push(await app.open("r", cookie));
    await waitFor(() => streams.every((st) => st.events.length >= 1));
    expect(w.ons.length, "the route watches the storage").toBeGreaterThan(0);
    w.failing.add(KEY);
    for (const on of w.ons) on({ kind: "committed", keys: [KEY] });
    await waitFor(() => streams.every((st) => st.ended()));
    await settle();
    for (const st of streams) expect(st.events).toEqual([{ kind: "reset" }]);
    expect(unhandled).toEqual([]);
  } finally {
    process.off("unhandledRejection", onUnhandled);
  }
});

/** A member stream on `h` whose response body nothing reads until `read()`, which reads it whole, to its end or to the bound of `waitFor`. */
async function unread(h: Harness, cookie: string) {
  const ac = new AbortController();
  const res = await h.app.fetch(
    new Request(`${BASE}${roomChannel.path}?room=r`, {
      headers: { accept: "text/event-stream", cookie },
      signal: ac.signal,
    }),
  );
  return {
    abort: () => ac.abort(),
    read: async (): Promise<{ ended: boolean; events: unknown[] }> => {
      const reader = res.body?.getReader();
      const dec = new TextDecoder();
      const state = { text: "", ended: false };
      const pump = async (): Promise<void> => {
        if (reader === undefined) return;
        for (;;) {
          const r = await reader.read();
          if (r.done) return;
          state.text += dec.decode(r.value, { stream: true });
        }
      };
      void pump()
        .catch(() => undefined)
        .then(() => {
          state.ended = true;
        });
      await settle(200);
      const events = state.text
        .split("\n")
        .filter((l) => l.startsWith("data:"))
        .map((l): unknown => {
          const parsed: unknown = JSON.parse(l.slice(5));
          return field(parsed, "ok") === true ? field(parsed, "value") : parsed;
        });
      return { ended: state.ended, events };
    },
  };
}

test("under sim, a member stream whose body is not read holds 256 publishes waiting and does not end, and 300 end it with no `closed` event, as a drop", async () => {
  for (const [n, ends] of [
    [256, false],
    [300, true],
  ] as const) {
    const h = await serve();
    try {
      const reader = await h.enroll();
      const publisher = await h.enroll();
      const st = await unread(h, reader);
      await settle();
      for (let i = 0; i < n; i++) {
        const res = await h.post(
          roomChannel.path,
          { message: { text: `t${i}` } },
          { cookie: publisher, search: "?room=r" },
        );
        expect(res.status, "the publish is answered").toBe(200);
      }
      await settle();
      const { ended, events } = await st.read();
      expect(ended, `${n} publishes`).toBe(ends);
      expect(events[0]).toEqual({ kind: "reset" });
      expect(
        events.some((e) => field(e, "kind") === "closed"),
        `${n} publishes: no closed event`,
      ).toBe(false);
      const texts = events.filter((e) => field(e, "kind") === "message").map((e) => field(field(e, "message"), "text"));
      if (ends) expect(texts.length).toBeLessThan(n);
      else expect(texts).toEqual(Array.from({ length: n }, (_, i) => `t${i}`));
      st.abort();
    } finally {
      await h.dispose();
    }
  }
});
