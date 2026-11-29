type Rec = Readonly<Record<string, unknown>>;
const isRec = (v: unknown): v is Rec => typeof v === "object" && v !== null;

/**
 * The token sets a motion check judges (k.motion-rules Checks): the tokens as written, then for each theme the tokens with
 * that theme's groups laid over them, name by name, in `themes` order; a theme can give a moving `reduced` or a
 * longer duration that the base values do not.
 */
export function tokenVariants(tokens: Rec): Rec[] {
  const out: Rec[] = [tokens];
  const themes = tokens.themes;
  if (!isRec(themes)) return out;
  for (const theme of Object.values(themes)) {
    if (!isRec(theme)) continue;
    const laid: Record<string, unknown> = { ...tokens };
    for (const [group, values] of Object.entries(theme)) {
      const base = tokens[group];
      if (isRec(values)) laid[group] = { ...(isRec(base) ? base : {}), ...values };
    }
    out.push(laid);
  }
  return out;
}
