import type { Ctx } from "@keel/ctx";
import { task } from "@keel/reactive";
import { attempt } from "@keel/schema";
import { tx } from "@keel/store";
import { afterRejection } from "../../unsafe/afterRejection.ts";
import { recovering } from "../../unsafe/recovering.ts";
import type { OutboxResult } from "../OutboxResult.ts";
import type { Config } from "./Config.ts";
import { fault } from "./fault.ts";
import { field } from "./field.ts";
import { flowOf } from "./flowOf.ts";
import { outcomeOf } from "./outcomeOf.ts";
import { persist } from "./persist.ts";

const obj = (x: unknown): object => (typeof x === "object" && x !== null ? x : {});
/** The entry waits for its owner: the ctx's owner became `""` before its answer. */
const held: OutboxResult<unknown> = { state: "queued" };
/** The server answered `offline.signin`. */
const paused: OutboxResult<unknown> = { state: "queued" };

/**
 * Sends the outbox's `queued` entries of the ctx's owner that the ctx holds (added or loaded there) in order, one request
 * at a time (std.offline Flush), unless that ctx's flush is already running, through the module's service, whose answers `outcomeOf` reads; with no owner given on the
 * ctx it posts nothing. Each post's `body.write` is `{ key, base, owner }` of its entry, and an answer whose error
 * `code` is `offline.owner` (the action refused the owner, std.outbox-owner) fails that entry alone with `offline.owner`,
 * never to be posted again. An entry is posted only while, once its `sending` write settles, it is still `sending` and its
 * owner is the ctx's; otherwise, or when its owner stops being the ctx's while it is in flight and it is not `sent`, it
 * is `failed` with `offline.owner`, unless the ctx's owner became `""`, which leaves it `queued`. An answer whose error
 * `code` is `offline.signin` (the request had no user) leaves the entry `queued` and pauses the flush on that ctx until
 * `send` or `drain` gives an owner again. A network failure keeps the
 * entry queued, stops, and retries 1 s later doubling to 60 s on `ctx.clock` while online. A queued entry whose own
 * storage write (`send`, a `'mine'` `resolve`) has not settled is waited for in its place. An entry naming no endpoint
 * of the api is `failed` (`api.input`). A storage write that rejects or times out fails the entry in hand
 * (`offline.storage`) unless it is the write recording the server's answer (`sent`, `conflict`, `failed`), which then
 * stands and is resolved; either way the outbox is written once more and the flush ends. Any other throw ends the flush, leaves the
 * entries as they are and is rethrown. Resolves the settlement of entry `key`: `failed` with `offline.owner` when
 * another owner failed it before the flush reached it, else `queued` when the flush stops before it.
 */
export function flush(ctx: Ctx, c: Config, key = ""): Promise<OutboxResult<unknown>> {
  const f = flowOf(c, ctx);
  f.ended = false;
  const done = new Promise<OutboxResult<unknown>>((go) => f.waits.set(key, go));
  run(ctx, c);
  return done;
}

/**
 * Starts the loop as a task of the outbox's own scope (k.reactive Tasks): the loop belongs to the outbox, not to the
 * handler that sent; it settles every waiter before a throw, which the task reports to `ctx`. With the outbox's scope
 * gone the loop does not start, and each waiter settles as the loop's end would settle it.
 */
function run(ctx: Ctx, c: Config): void {
  const root = c.root;
  if (root !== undefined && c.live) {
    root.run(() => task(ctx, (signal) => loop(ctx, c, signal)));
    return;
  }
  const f = flowOf(c, ctx);
  if (f.busy) return;
  for (const [k, go] of f.waits)
    go(entryState(c, k) === "failed" ? { state: "failed", error: fault(c, "offline.owner") } : { state: "queued" });
  f.waits.clear();
}

const entryState = (c: Config, key: string) => c.store.get("entries").find((x) => x.key === key)?.state;

async function loop(ctx: Ctx, c: Config, signal: AbortSignal): Promise<void> {
  const f = flowOf(c, ctx);
  if (f.busy) return;
  f.busy = true;
  f.timer.abort();
  // Set once a storage write rejects: only that throw fails the entry in hand.
  let lost = false;
  // The answer that settled the entry in hand: a failed write that records it leaves the answer standing.
  let answer: OutboxResult<unknown> | undefined;
  const done = (key: string, out: OutboxResult<unknown>): void => {
    f.waits.get(key)?.(out);
    f.waits.delete(key);
  };
  const put = (key: string, state: string, extra: object, out?: OutboxResult<unknown>): Promise<void> => {
    const payload: unknown = { key, state, ...extra };
    void tx(c.settle, payload);
    answer = out;
    return afterRejection(persist(ctx, c), () => {
      lost = true;
    });
  };
  const stateOf = (key: string) => c.store.get("entries").find((x) => x.key === key)?.state;
  let key = "";
  try {
    await recovering(
      async () => {
        for (;;) {
          const who = f.owner;
          const e = c.store.get("entries").find((x) => x.state === "queued" && x.owner === who && f.held.has(x.key));
          if (!c.live || f.ended || signal.aborted || !ctx.net.online() || e === undefined || f.paused) break;
          // An entry whose own write to `ctx.storage` has not settled: wait for it, then look again (it may be `failed`).
          const writing = c.writes.get(e.key);
          if (writing !== undefined) {
            await writing;
            continue;
          }
          key = e.key;
          answer = undefined;
          await put(e.key, "sending", {});
          if (!c.live) break;
          // A `drain` with another owner may fail the entry at any await: it is posted only while the owner's and `sending`.
          const mine = (): boolean => f.owner === e.owner && stateOf(e.key) === "sending";
          const gone = { state: "failed" as const, error: fault(c, "offline.owner") };
          const away = (): OutboxResult<unknown> => (f.owner === "" && stateOf(e.key) === "sending" ? held : gone);
          const call = Object.hasOwn(c.api, e.endpoint) ? c.client[e.endpoint] : undefined;
          const body = { ...obj(field(e.input, "body")), write: { key: e.key, base: e.base, owner: e.owner } };
          const got = !mine()
            ? away()
            : call
              ? outcomeOf(
                  await call({ params: field(e.input, "params"), query: field(e.input, "query"), body }, ctx),
                  f.again === e.key,
                  gone,
                  paused,
                )
              : {
                  state: "failed" as const,
                  error: { code: "api.input" as const, message: e.endpoint, data: { issues: [] } },
                };
          // A 2xx answer stands whatever changed in flight: the server committed the write.
          const out = got?.state === "sent" || mine() ? got : away();
          f.again = out ? undefined : e.key;
          if (out === held || out === paused) {
            await put(e.key, "queued", {});
            if (out === held) continue;
            f.paused = true;
            break;
          }
          if (out?.state === "queued") {
            await put(e.key, "queued", {});
            if (ctx.net.online() && !f.ended) {
              const timer = new AbortController();
              f.timer = timer;
              const wait = f.delay;
              // The retry is the outbox's task too: the wait ends at the delay, or at a new flush's abort of `timer`.
              c.root?.run(() =>
                task(ctx, async (again) => {
                  again.addEventListener("abort", () => timer.abort());
                  // Only the wait's own abort ends it quietly; a clock that throws or rejects fails the task.
                  await ctx.clock.after(wait, timer.signal).then(
                    () => loop(ctx, c, again),
                    (e: unknown) => (timer.signal.aborted ? undefined : Promise.reject(e)),
                  );
                }),
              );
            }
            f.delay = Math.min(f.delay * 2, 60_000);
            break;
          }
          await put(e.key, out?.state ?? "queued", out?.state === "sent" ? {} : { ...out }, out);
          if (out?.state === "sent") f.held.delete(e.key);
          if (out) {
            f.delay = 1000;
            done(e.key, out);
          }
        }
      },
      async () => {
        // Any other throw leaves the entries as they are and is rethrown once the flush is released.
        if (!lost) return false;
        // A storage write that rejected: the entry in hand, unless an answer settled it, is failed in memory; the outbox
        // is written once more (best effort).
        const error = fault(c, "offline.storage");
        if (!answer) void tx(c.settle, { key, state: "failed", error });
        void (await attempt(() => persist(ctx, c)));
        done(key, answer ?? { state: "failed", error });
        return true;
      },
    );
  } finally {
    f.busy = false;
    for (const [k, go] of f.waits)
      go(stateOf(k) === "failed" ? { state: "failed", error: fault(c, "offline.owner") } : { state: "queued" });
    f.waits.clear();
  }
}
