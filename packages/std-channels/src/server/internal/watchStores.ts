import { type Ctx, supervise } from "@keel/ctx";
import { attempt } from "@keel/schema";
import { Rejected } from "../../internal/Rejected.schema.ts";
import type { Hub } from "./Hub.ts";
import type { StoreWatch } from "./StoreWatch.ts";
import { remoteSaves } from "./remoteSaves.ts";

/** How long a stream waits on `ctx.clock` for the storage watch to be listening. */
const LISTEN_MS = 5_000;

/**
 * Holds the hub's one watch on `ctx.storage` (k.persist Watch) for a stream of a route with `stores`, starting it with the
 * first holder: resolves the release once it is listening, which stops the watch with the last; `lost` runs when the watch
 * reports `lost` or a read of a reported key fails. Resolves a no-op release when the storage has no `watch`, and `undefined`
 * when the watch refused or was not listening within 5,000 ms on `ctx.clock`. Starting the watch is supervised as
 * `channels.storage` (k.supervise): a rejection of any value is reported once and is a refusal.
 */
export async function watchStores(ctx: Ctx, hub: Hub, lost: () => void): Promise<(() => void) | undefined> {
  const { storage } = ctx;
  if (storage.watch === undefined) return () => undefined;
  let watch = hub.watch;
  if (watch === undefined) {
    const holders = new Set<() => void>();
    const made: StoreWatch = {
      stop: undefined,
      holders,
      ready: Promise.resolve(false),
    };
    const started = storage.watch((report) => {
      if (report.kind === "committed") {
        // Each open stream takes the keys into its own queue: its request reads them and delivers, in order.
        remoteSaves(ctx, hub, report.keys);
        return;
      }
      if (hub.watch === made) hub.watch = undefined;
      const gone = [...holders];
      holders.clear();
      for (const f of gone) f();
    });
    made.ready = supervise(ctx, "channels.storage", () => started, Rejected.make({})).then((got) => {
      if (!got.ok)
        switch (got.error.code) {
          // The start threw and `supervise` reported it: the watch is not listening.
          case "channels.rejected":
            return false;
        }
      made.stop = got.value;
      // Every holder released it while it was starting: it stops as it starts listening.
      if (holders.size === 0) got.value();
      return true;
    });
    hub.watch = made;
    watch = made;
  }
  const mine = watch;
  mine.holders.add(lost);
  const release = (): void => {
    mine.holders.delete(lost);
    if (mine.holders.size > 0) return;
    if (hub.watch === mine) hub.watch = undefined;
    // Listening: it stops now; still starting, `ready` stops it once it listens.
    mine.stop?.();
  };
  const timer = new AbortController();
  // The bound: `undefined` once it has passed, and when it is stopped first.
  const late = attempt(
    () => ctx.clock.after(LISTEN_MS, timer.signal),
    (x) => (x === timer.signal.reason ? Rejected.make({}) : undefined),
  ).then((waited): undefined => {
    if (!waited.ok)
      switch (waited.error.code) {
        // Stopped: the watch answered within the bound.
        case "channels.rejected":
          return;
      }
  });
  // The start answers as a `Result` and the bound is awaited once aborted, so the race leaves no promise behind.
  const heard = supervise(ctx, "channels.storage", () => mine.ready, Rejected.make({}));
  const won = await Promise.race([heard, late]);
  timer.abort();
  await late;
  // Listening: `ready` said so; the bound, or a refusal its supervisor reported, is not.
  const refused = (): undefined => {
    release();
    return undefined;
  };
  if (won === undefined) return refused();
  if (!won.ok)
    switch (won.error.code) {
      case "channels.rejected":
        return refused();
    }
  return won.value ? release : refused();
}
