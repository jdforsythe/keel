/** A `<n>`: digits with an optional `.` and digits, no sign (k.values Numbers and lengths). */
const N = /^\d+(?:\.\d+)?$/;
const EASE_WORDS = ["linear", "ease", "ease-in", "ease-out", "ease-in-out"];
const JUMPS = ["jump-start", "jump-end", "jump-none", "jump-both", "start", "end"];

/** The number `s` writes, an `<n>` or `-` and an `<n>` when `signed`, else `null`. */
function num(s: string, signed: boolean): number | null {
  const neg = signed && s.startsWith("-");
  const body = neg ? s.slice(1) : s;
  if (!N.test(body)) return null;
  return neg ? -Number(body) : Number(body);
}

const within = (n: number | null, lo: number, hi: number): boolean => n !== null && n >= lo && n <= hi;

/** The arguments of `<f>(a, b, ...)`, joined by `, ` exactly, or `null` when `v` is not that call. */
function args(v: string, f: string): string[] | null {
  if (!v.startsWith(`${f}(`) || !v.endsWith(")")) return null;
  const inner = v.slice(f.length + 1, -1);
  const parts = inner.split(", ");
  return parts.every((p) => p !== "" && !p.includes(",") && !p.includes("(") && !p.includes(")")) ? parts : null;
}

/** An `ease` value: a keyword, `cubic-bezier(<x>, <y>, <x>, <y>)`, `linear(<s>, ...)` or `steps(<i>, <j>)`. */
function isEase(v: string): boolean {
  if (EASE_WORDS.includes(v)) return true;
  const bezier = args(v, "cubic-bezier");
  if (bezier !== null)
    return (
      bezier.length === 4 &&
      bezier.every((a, i) => (i % 2 === 0 ? within(num(a, false), 0, 1) : within(num(a, true), -2, 3)))
    );
  const stops = args(v, "linear");
  if (stops !== null)
    return (
      stops.length >= 2 &&
      stops.length <= 64 &&
      stops.every((s) => {
        const [y = "", at, ...rest] = s.split(" ");
        if (rest.length > 0 || !within(num(y, true), -2, 3)) return false;
        return at === undefined || (at.endsWith("%") && within(num(at.slice(0, -1), false), 0, 100));
      })
    );
  const steps = args(v, "steps");
  if (steps !== null) {
    const [i = "", j = ""] = steps;
    return steps.length === 2 && /^[1-9]\d*$/.test(i) && Number(i) <= 100 && JUMPS.includes(j);
  }
  return false;
}

/** A `rotate` value: `-360` to `360` then `deg`, or `-1` to `1` then `turn`. */
function isRotate(v: string): boolean {
  if (v.endsWith("deg")) return within(num(v.slice(0, -3), true), -360, 360);
  if (v.endsWith("turn")) return within(num(v.slice(0, -4), true), -1, 1);
  return false;
}

/**
 * Whether `v` is in the form of motion group `group` (k.values): `ease`, `opacity` (`0` to `1`), `shift` (two
 * `<lp>`s, each optionally after `-`, x then y), `scale` (one or two `<n>` from 0 to 4) or `rotate`; `motion` is one
 * `<n>` then `ms` or `s` (a pair's parts each). `isLp` reads an `<lp>` as the other groups do. `null` for any other group.
 */
export function motionHolds(group: string, v: string, isLp: (s: string) => boolean): boolean | null {
  switch (group) {
    case "motion":
      return /^\d+(?:\.\d+)?m?s$/.test(v);
    case "ease":
      return isEase(v);
    case "opacity":
      return within(num(v, false), 0, 1);
    case "shift": {
      const parts = v.split(" ");
      return parts.length === 2 && parts.every((p) => isLp(p.startsWith("-") ? p.slice(1) : p));
    }
    case "scale": {
      const parts = v.split(" ");
      return parts.length >= 1 && parts.length <= 2 && parts.every((p) => within(num(p, false), 0, 4));
    }
    case "rotate":
      return isRotate(v);
    default:
      return null;
  }
}
