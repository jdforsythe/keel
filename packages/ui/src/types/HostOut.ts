/**
 * What host element code is given at `mount` to report back (k.host-code): `emit(e)`, a `signal` that aborts after
 * `dispose`, and `frame(step)`, which calls `step(dt)` once per animation frame until `step` returns `false` or
 * `signal` aborts (k.host-code Motion).
 */
export type HostOut<E> = {
  readonly emit: (e: E) => void;
  readonly signal: AbortSignal;
  readonly frame: (step: (dt: number) => boolean | void) => void;
};
