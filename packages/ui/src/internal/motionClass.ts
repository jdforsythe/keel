import { className } from "./className.ts";
import type { motionKinds } from "./motionKinds.ts";

/** A field of a motion prop as its class key writes it: a list joined by `.`, anything else as text. */
const part = (v: unknown): string => (Array.isArray(v) ? v.map(String).join(".") : v === undefined ? "" : String(v));

/** The fields of each motion prop, in the order its class key lists them. */
const FIELDS: Readonly<Record<(typeof motionKinds)[number], readonly string[]>> = {
  transition: ["props", "duration", "ease", "delay"],
  animate: ["name", "duration", "ease", "delay", "iterations", "direction", "fill", "timeline", "range"],
  enter: ["name", "duration", "ease", "delay", "stagger"],
  exit: ["name", "duration", "ease", "delay"],
};

/**
 * The one class a motion prop's value compiles to (k.aria Motion): `className` of the prop and its fields in a fixed
 * order, so equal values give one class wherever they are written, in `compileStyles` and at run time alike.
 */
export function motionClass(kind: (typeof motionKinds)[number], v: Readonly<Record<string, unknown>>): string {
  return className(kind, FIELDS[kind].map((f) => part(v[f])).join("~"));
}
