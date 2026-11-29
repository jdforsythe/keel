/**
 * The motion choice a document request carries (k.motion Choice): `reduce` when its `keel-motion` cookie is exactly
 * `reduce`, else undefined. No value turns on motion the platform turned off.
 */
export function motionOf(raw: Request): "reduce" | undefined {
  for (const part of (raw.headers.get("cookie") ?? "").split(";")) {
    const eq = part.indexOf("=");
    if (eq < 0 || part.slice(0, eq).trim() !== "keel-motion") continue;
    return part.slice(eq + 1).trim() === "reduce" ? "reduce" : undefined;
  }
  return undefined;
}
