import type { MotionLiteral } from "../../types/MotionLiteral.ts";
import type { MotionUse } from "../../types/MotionUse.ts";

const isRec = (v: unknown): v is Readonly<Record<string, unknown>> => typeof v === "object" && v !== null;

/** A look's motion prop as literal fields: strings, numbers and lists of strings. */
function literal(v: unknown): MotionLiteral | undefined {
  if (!isRec(v)) return undefined;
  const out: Record<string, string | number | readonly string[]> = {};
  for (const [k, x] of Object.entries(v)) {
    if (typeof x === "string" || typeof x === "number") out[k] = x;
    else if (Array.isArray(x)) out[k] = x.filter((i): i is string => typeof i === "string");
  }
  return out;
}

/**
 * `u`'s `animate` and `transition` as the element plays them (k.aria Motion): its own, else its literal `look`'s from
 * `tokens`, so a look's motion is judged at each use.
 */
export function withLook(
  tokens: Readonly<Record<string, unknown>>,
  u: MotionUse,
): { readonly animate: MotionLiteral | undefined; readonly transition: MotionLiteral | undefined } {
  const set = u.look === undefined ? undefined : Reflect.get(Object(tokens.look), u.look);
  const from = (kind: "animate" | "transition"): MotionLiteral | undefined =>
    isRec(set) && Object.hasOwn(set, kind) ? literal(set[kind]) : undefined;
  return { animate: u.animate ?? from("animate"), transition: u.transition ?? from("transition") };
}
