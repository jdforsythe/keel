import { realmShared } from "./realmShared.ts";

/**
 * A sim clock's synchronous timers, keyed by the clock (k.motion Choice): `schedule(ms, fn)` runs `fn` when `advance`
 * reaches `now() + ms`, inside that `advance`, and returns the call that cancels it. A real clock has none, so a frame
 * loop there runs on the platform's animation frame.
 */
export const frameTimers: WeakMap<object, (ms: number, fn: () => void) => () => void> = realmShared("keel.frameTimers");
