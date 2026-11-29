/** Shared by every runtime copy in the realm, so a harness's fresh module graph sees the marks too. */
const KEY = Symbol.for("keel.pausable");

/**
 * The elements whose `paused` is bound to a value that can change (k.aria Motion), a signal, a computed or a
 * compiled expression, marked by `@keel/ui` as it renders them, so the render check's E1828 (k.motion-rules Checks) knows
 * an animation has its pause control.
 */
export function pausable(): WeakSet<Element> {
  const shared: unknown = Reflect.get(globalThis, KEY);
  if (shared instanceof WeakSet) return shared;
  const made = new WeakSet<Element>();
  Reflect.set(globalThis, KEY, made);
  return made;
}
