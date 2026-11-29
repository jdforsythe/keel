// A stream's waiting deliveries (std.channels-limits Waiting deliveries): what is queued, what is read, what the bound counts.
import { createCtx } from "@keel/ctx";
import { report } from "@keel/ctx/internal";
import { scope } from "@keel/reactive";
import { manifest } from "@keel/router";
import { contract } from "@keel/router/contract";
import { s } from "@keel/schema";
import { createApp, topology } from "@keel/server";
import { store } from "@keel/store";
import { expect, test, vi } from "vitest";
import { channel } from "../src/channel.ts";
import { channelRoute } from "../src/server/channelRoute.server.ts";
import { hubOf } from "../src/server/internal/hubOf.ts";
import { remoteSaves } from "../src/server/internal/remoteSaves.ts";

const BASE = "http://localhost";
const Flag = s.object({ on: s.boolean() });
const flags = () => ({ flag: store(Flag, { on: true }, { id: "t.flag" }) });
const room = channel("t.room", {
  path: "/api/room/events",
  params: s.object({ room: s.string() }),
  message: s.object({ text: s.string() }),
});
const t = contract("t", {
  "t.room": { method: "GET", path: "/api/room/events", query: room.params, events: true, output: room.events },
  "t.publish": { method: "POST", path: "/api/room/events", query: room.params, body: room.body, output: s.object({}) },
});

const turn = () => new Promise<void>((r) => setImmediate(r));
async function until(pred: () => boolean): Promise<void> {
  for (let i = 0; i < 2000 && !pred(); i++) await turn();
  if (!pred()) throw new Error("condition not reached");
}

async function serve() {
  const ctx = createCtx({ mode: "sim", seed: 1337 });
  const route = channelRoute(t, room, { id: "t.room", publish: "t.publish", stores: flags, member: () => true });
  const routes = manifest(t, { "t.room": { loader: route.loader }, "t.publish": { action: route.action } });
  const app = await createApp({
    topology: topology({ web: { modules: ["t"], adapter: "node" } }),
    routes,
    ctx,
    mode: "dev",
  });
  const ac = new AbortController();
  const res = await app.fetch(
    new Request(`${BASE}${room.path}?room=a`, { headers: { accept: "text/event-stream" }, signal: ac.signal }),
  );
  const lines: unknown[] = [];
  const state = { ended: false };
  const reading = (async () => {
    const reader = res.body?.getReader();
    const dec = new TextDecoder();
    try {
      for (let r = await reader?.read(); r !== undefined && !r.done; r = await reader?.read())
        for (const l of dec.decode(r.value).split("\n"))
          if (l.startsWith("data:")) lines.push(Reflect.get(Object(JSON.parse(l.slice(5))), "value"));
    } finally {
      state.ended = true;
    }
  })();
  const post = (text: string) =>
    app.fetch(
      new Request(`${BASE}${room.path}?room=a`, {
        method: "POST",
        body: JSON.stringify({ message: { text } }),
        headers: { accept: "application/json", "content-type": "application/json", "x-keel": "1", origin: BASE },
      }),
    );
  const close = async (): Promise<void> => {
    ac.abort();
    await reading.then(
      () => undefined,
      () => undefined,
    );
  };
  return { ctx, lines, ended: () => state.ended, post, close };
}

/** The stored snapshot of `t.flag` at the head a fresh copy has after `saves` writes. */
let copies = 0;
const stored = (saves: number): string => {
  const id = `t.copy${String(copies++)}`;
  const copy = scope(() => undefined, { detached: true }).run(() => store(Flag, { on: true }, { id }));
  const snapshot = copy.snapshot({ meta: true });
  return JSON.stringify({ ...snapshot, head: saves });
};

test("a committed report of 300 keys of stores the stream does not follow queues nothing and reads nothing", async () => {
  const h = await serve();
  await until(() => h.lines.length === 1);
  const get = vi.spyOn(h.ctx.storage, "get");
  remoteSaves(
    h.ctx,
    hubOf(h.ctx),
    Array.from({ length: 300 }, (_, i) => `keel.store.other.${String(i)}`),
  );
  expect((await h.post("hi")).status).toBe(200);
  await until(() => h.lines.length === 2);
  expect(h.lines[1]).toEqual({ kind: "message", message: { text: "hi" } });
  expect(h.ended()).toBe(false);
  expect(get.mock.calls.filter(([key]) => key.startsWith("keel.store.other."))).toEqual([]);
  await h.close();
});

test("300 committed reports of a followed store wait as one read, and the stream gets one saved with the stored head", async () => {
  const h = await serve();
  await until(() => h.lines.length === 1);
  await h.ctx.storage.set("keel.store.t.flag", stored(7));
  for (let i = 0; i < 300; i++) remoteSaves(h.ctx, hubOf(h.ctx), ["keel.store.t.flag"]);
  expect((await h.post("after")).status).toBe(200);
  await until(() => h.lines.length === 3);
  expect(h.lines.slice(1)).toEqual([
    { kind: "saved", store: "t.flag", head: 7 },
    { kind: "message", message: { text: "after" } },
  ]);
  expect(h.ended()).toBe(false);
  await h.close();
});

test("a save reported 300 times with one head waits once", async () => {
  const h = await serve();
  await until(() => h.lines.length === 1);
  await h.ctx.storage.set("keel.store.t.flag", stored(3));
  for (let i = 0; i < 300; i++) report(h.ctx, { kind: "save", store: "t.flag", head: 3, from: 2 });
  for (let i = 0; i < 300; i++) report(h.ctx, { kind: "save", store: "t.unfollowed", head: i, from: i - 1 });
  expect((await h.post("after")).status).toBe(200);
  await until(() => h.lines.length === 3);
  expect(h.lines.slice(1)).toEqual([
    { kind: "saved", store: "t.flag", head: 3 },
    { kind: "message", message: { text: "after" } },
  ]);
  expect(h.ended()).toBe(false);
  await h.close();
});

test("257 messages waiting end the stream with no closed event", async () => {
  const h = await serve();
  await until(() => h.lines.length === 1);
  for (const sink of hubOf(h.ctx).sinks) for (let i = 0; i < 257; i++) sink.post({ text: String(i) });
  await until(() => h.ended());
  expect(h.lines.some((l) => Reflect.get(Object(l), "kind") === "closed")).toBe(false);
  await h.close();
});
