// Copy of packages/ui/src/internal/motionClass.ts: the compiler may not import @keel/ui (later in tooling/deps.json);
// keep both in step: test/className.test.ts asserts they agree.
import { className } from "./className.ts";

/** A field of a motion prop as its class key writes it: a list joined by `.`, anything else as text. */
const part = (v: unknown): string => (Array.isArray(v) ? v.map(String).join(".") : v === undefined ? "" : String(v));

/** The fields of each motion prop, in the order its class key lists them. */
const FIELDS: Readonly<Record<string, readonly string[]>> = {
  transition: ["props", "duration", "ease", "delay"],
  animate: ["name", "duration", "ease", "delay", "iterations", "direction", "fill", "timeline", "range"],
  enter: ["name", "duration", "ease", "delay", "stagger"],
  exit: ["name", "duration", "ease", "delay"],
};

/**
 * The one class a motion prop's value compiles to (k.aria Motion), as `@keel/ui`'s `motionClass` names it, so a
 * look's `transition`, `animate`, `enter` and `exit` lower to the classes the runtime reads; `undefined` for another prop.
 */
export function motionClassOf(kind: string, v: Readonly<Record<string, unknown>>): string | undefined {
  const fields = FIELDS[kind];
  return fields === undefined ? undefined : className(kind, fields.map((f) => part(v[f])).join("~"));
}
