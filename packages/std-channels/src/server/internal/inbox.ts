/** The deliveries a stream holds before its reader takes them (std.channels-limits Waiting deliveries); past this the stream ends and its client re-reads. */
const MAX_PENDING = 256;

/**
 * A stream's pending items, the deliveries its reader has not run yet. `next` resolves the oldest, or undefined once
 * `signal` aborts or the inbox overflowed (a push with `MAX_PENDING` items waiting: a reader that stopped reading ends
 * instead of holding memory). A wait leaves no listener on `signal` once it ends.
 */
export function inbox<T>() {
  const items: T[] = [];
  let wake = (): void => undefined;
  let over = false;
  return {
    push(item: T): void {
      if (items.length >= MAX_PENDING) over = true;
      else items.push(item);
      wake();
    },
    async next(signal: AbortSignal): Promise<T | undefined> {
      while (items.length === 0 && !over && !signal.aborted)
        await new Promise<void>((r) => {
          const done = (): void => {
            signal.removeEventListener("abort", done);
            r();
          };
          wake = done;
          signal.addEventListener("abort", done, { once: true });
        });
      return over || signal.aborted ? undefined : items.shift();
    },
  };
}
