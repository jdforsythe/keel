/**
 * Where a task is server work (k.reactive Tasks, E1209): `on` once a process serves for good (the production entry),
 * and `here()` while code runs in a server's own work (a request `createApp` serves), which a process that also
 * renders a client (a test) can tell apart.
 */
export const serverProcess: { on: boolean; here: () => boolean } = { on: false, here: () => false };
