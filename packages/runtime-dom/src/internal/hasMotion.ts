/** Whether `el` writes the motion prop `kind` (k.runtime Motion): its class list holds that prop's class, `k-<kind>-…`. */
export function hasMotion(el: Element, kind: "enter" | "exit"): boolean {
  const lead = `k-${kind}-`;
  for (const c of el.classList) if (c.startsWith(lead)) return true;
  return false;
}
