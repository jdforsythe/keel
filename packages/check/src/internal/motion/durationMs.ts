/**
 * The milliseconds `motion` token `name` lasts (k.values): its value or a pair's `full`, or with `reduced` its
 * reduced value (`0` for a single value). `undefined` when the tokens lack it or its value reads as no duration.
 */
export function durationMs(
  tokens: Readonly<Record<string, unknown>>,
  name: unknown,
  reduced = false,
): number | undefined {
  const motion = tokens.motion;
  if (typeof name !== "string" || typeof motion !== "object" || motion === null || !Object.hasOwn(motion, name))
    return undefined;
  const v: unknown = Reflect.get(motion, name);
  const text =
    typeof v === "string"
      ? reduced
        ? "0ms"
        : v
      : typeof v === "object" && v !== null
        ? Reflect.get(v, reduced ? "reduced" : "full")
        : undefined;
  if (typeof text !== "string") return undefined;
  const m = /^(\d+(?:\.\d+)?)(ms|s)$/.exec(text);
  if (m === null) return undefined;
  return Number(m[1]) * (m[2] === "s" ? 1000 : 1);
}
