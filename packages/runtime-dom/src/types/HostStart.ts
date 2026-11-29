/** What host element code is given at `mount` to report back (k.host-code): `emit(e)`, `task(work)` (k.host-work), `signal`, aborted after `dispose`, and `frame(step)`. */
type Out<E> = {
  readonly emit: (e: E) => void;
  readonly task: (work: (signal: AbortSignal) => Promise<unknown>) => void;
  readonly signal: AbortSignal;
  readonly frame: (step: (dt: number) => unknown) => void;
};

/** Host element code as the runtime calls it (`@keel/ui`'s `HostCode`): `start` runs `mount`. */
export type HostStart<I, E> = {
  start(node: HTMLElement, value: I, out: Out<E>): { update(value: I, prev: I): void; dispose(): void };
};
