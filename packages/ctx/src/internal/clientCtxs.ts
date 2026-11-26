/**
 * The client ctxs (k.ctx Reports): each ctx a `mount` or `resume` renders with, a native shell's entry's included. An
 * `error` event on one that no observer receives also goes to the platform's report.
 */
export const clientCtxs: WeakSet<object> = new WeakSet();
