/**
 * Whether a module's source may set the visitor's motion choice (k.motion Choice, the head script): it names
 * `appearance` and holds a `set(` call whose argument is not an object literal leaving `motion` out, so a
 * `set(opts)` with a variable counts. Read as text, before types: a miss would ship a first paint that moves.
 */
export function setsMotion(code: string): boolean {
  if (!code.includes("appearance")) return false;
  for (let i = code.indexOf("set("); i >= 0; i = code.indexOf("set(", i + 4)) {
    const before = code[i - 1] ?? "";
    if (/[A-Za-z0-9_$]/.test(before)) continue;
    let j = i + 4;
    while (j < code.length && /\s/.test(code[j] ?? "")) j++;
    if (code[j] !== "{") return true;
    let depth = 0;
    let k = j;
    for (; k < code.length; k++) {
      const c = code[k];
      if (c === "{") depth++;
      else if (c === "}" && --depth === 0) break;
    }
    if (/(^|[^A-Za-z0-9_$])motion\b/.test(code.slice(j + 1, k)) || /\.\.\./.test(code.slice(j + 1, k))) return true;
  }
  return false;
}
