import type { Ctx } from "@keel/ctx";
import { report } from "@keel/ctx/internal";

/** Each ctx's one `unhandledrejection` listener and how many roots hold it. */
const held = new WeakMap<Ctx, { n: number; readonly off: () => void }>();

/**
 * Listen for the window's `unhandledrejection` for `ctx` while a root holds it (k.runtime Rejections): one listener per
 * ctx, removed when the last root releases it. Each rejection is an `error` event to the ctx's observers,
 * `keel.unexpected` with `String(reason)` and `data.at` `""`; never `preventDefault`, and never the platform's report,
 * which the browser has already made. Returns the release.
 */
export function listenRejections(ctx: Ctx): () => void {
  // The global object by its methods: a DOM test environment's window is no instance of Node's `EventTarget`.
  const add: unknown = Reflect.get(globalThis, "addEventListener");
  const remove: unknown = Reflect.get(globalThis, "removeEventListener");
  if (typeof add !== "function" || typeof remove !== "function") return () => undefined;
  let h = held.get(ctx);
  if (h === undefined) {
    const on = (e: Event): void => {
      const reason: unknown = Reflect.get(e, "reason");
      report(
        ctx,
        { kind: "error", error: { code: "keel.unexpected", message: String(reason), data: { at: "" } } },
        false,
      );
    };
    Reflect.apply(add, globalThis, ["unhandledrejection", on]);
    h = { n: 0, off: () => void Reflect.apply(remove, globalThis, ["unhandledrejection", on]) };
    held.set(ctx, h);
  }
  h.n++;
  const mine = h;
  let released = false;
  return () => {
    if (released) return;
    released = true;
    if (--mine.n > 0) return;
    mine.off();
    held.delete(ctx);
  };
}
