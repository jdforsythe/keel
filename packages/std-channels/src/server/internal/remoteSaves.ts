import type { Ctx } from "@keel/ctx";
import type { Hub } from "./Hub.ts";
import { withinRead } from "./withinRead.ts";

const PREFIX = "keel.store.";

/**
 * A `committed` report of `ctx.storage`'s watch (k.persist Watch): each named store key is handed to every open stream,
 * in the report's order, with the read the streams share. A stream reads the key in its own turn, so the read and what
 * follows it are that stream's request's work: the key is read once across the streams, bounded at 5,000 ms on
 * `ctx.clock` and supervised as `channels.storage` (`withinRead`), so a rejection of any value is reported once.
 * Names no value.
 */
export function remoteSaves(ctx: Ctx, hub: Pick<Hub, "sinks">, keys: readonly string[]): void {
  const reads = new Map<string, Promise<string | null | undefined>>();
  const read = (key: string): Promise<string | null | undefined> => {
    const hit = reads.get(key) ?? withinRead(ctx, ctx.storage.get(key));
    reads.set(key, hit);
    return hit;
  };
  for (const key of keys) {
    if (!key.startsWith(PREFIX)) continue;
    for (const sink of [...hub.sinks]) sink.committed(key.slice(PREFIX.length), key, read);
  }
}
