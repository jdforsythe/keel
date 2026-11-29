import { composite, contrast } from "@keel/ui/css";
import type { MotionLiteral } from "../../types/MotionLiteral.ts";
import { durationMs } from "./durationMs.ts";
import { tokenVariants } from "./tokenVariants.ts";

type Rec = Readonly<Record<string, unknown>>;
const isRec = (v: unknown): v is Rec => typeof v === "object" && v !== null;

/** WCAG 2.3.1's general flash: at most 3 a second, judged once the animation plays for 1 s (k.motion-rules Checks). */
const MAX_PER_SECOND = 3;
const MIN_PLAY_MS = 1000;

/** A color's relative luminance, from its contrast with black: `(L + 0.05) / 0.05`. */
const luminance = (color: string): number | undefined => {
  try {
    return contrast(color, "#000000") * 0.05 - 0.05;
  } catch {
    return undefined;
  }
};

/** A token's value in scheme `i` (0 light, 1 dark): one value, or a `{ light, dark }` pair's. */
const inScheme = (v: unknown, i: number): unknown => (isRec(v) ? (i === 0 ? v.light : v.dark) : v);

/**
 * The luminance `bg` token `name` shows in scheme `i` over `backdrop` (a color token's name, or `undefined`): a color's
 * own, an overlay's composited over the backdrop (k.values Overlays); `undefined` when it has none there.
 */
function luminanceOf(tokens: Rec, name: unknown, i: number, backdrop: string | undefined): number | undefined {
  if (typeof name !== "string") return undefined;
  const color = Reflect.get(Object(tokens.color), name);
  if (color !== undefined) {
    const c = inScheme(color, i);
    return typeof c === "string" ? luminance(c) : undefined;
  }
  const o = Reflect.get(Object(tokens.overlay), name);
  const top = isRec(o) ? inScheme(o.value, i) : undefined;
  const under = backdrop === undefined ? undefined : inScheme(Reflect.get(Object(tokens.color), backdrop), i);
  if (typeof top !== "string" || typeof under !== "string") return undefined;
  try {
    return luminance(composite(top, under, "sRGB"));
  } catch {
    return undefined;
  }
}

/** The `over` colors of `bg` token `name` when it names an overlay, else none. */
const oversOf = (tokens: Rec, name: unknown): string[] => {
  const o = typeof name === "string" ? Reflect.get(Object(tokens.overlay), name) : undefined;
  const over = isRec(o) ? o.over : undefined;
  return Array.isArray(over) ? over.flatMap((x: unknown) => (typeof x === "string" ? [x] : [])) : [];
};

/** An opacity token's number, or `undefined`. */
const opacityOf = (tokens: Rec, name: unknown): number | undefined => {
  const v = typeof name === "string" ? Reflect.get(Object(tokens.opacity), name) : undefined;
  return typeof v === "string" ? Number(v) : undefined;
};

/**
 * Whether the pair of frames `a`, `b` is a change: `bg` luminances 0.1 apart with the darker below 0.8, in either
 * scheme and, where a `bg` names an overlay, over each of its `over` colors; or `opacity` 0.5 apart.
 */
function changes(tokens: Rec, a: Rec, b: Rec): boolean {
  const backdrops: (string | undefined)[] = [...new Set([...oversOf(tokens, a.bg), ...oversOf(tokens, b.bg)])];
  if (backdrops.length === 0) backdrops.push(undefined);
  const bg = [0, 1].some((i) =>
    backdrops.some((under) => {
      const x = luminanceOf(tokens, a.bg, i, under);
      const y = luminanceOf(tokens, b.bg, i, under);
      return x !== undefined && y !== undefined && Math.abs(x - y) >= 0.1 && Math.min(x, y) < 0.8;
    }),
  );
  const oa = opacityOf(tokens, a.opacity);
  const ob = opacityOf(tokens, b.opacity);
  return bg || (oa !== undefined && ob !== undefined && Math.abs(oa - ob) >= 0.5);
}

const offset = (k: string): number => (k === "from" ? 0 : k === "to" ? 100 : Number.parseInt(k, 10));

/** The changes over one iteration of keyframes `k`'s frames in offset order, and the last back to the first when it `wraps`. */
function changesOf(tokens: Rec, k: Rec, wraps: boolean): number {
  const frames = Object.entries(k)
    .flatMap(([key, f]): [string, Rec][] => (key === "reduced" || !isRec(f) ? [] : [[key, f]]))
    .sort((x, y) => offset(x[0]) - offset(y[0]))
    .map(([, f]) => f);
  const pairs = frames.slice(1).map((f, i): [Rec, Rec] => [frames[i] ?? {}, f]);
  const last = frames.at(-1);
  const first = frames[0];
  if (wraps && frames.length > 1 && last !== undefined && first !== undefined) pairs.push([last, first]);
  return pairs.filter(([x, y]) => changes(tokens, x, y)).length;
}

/**
 * E1830's judgement of one `animate` value (k.motion-rules Checks, WCAG 2.3.1): with no `timeline`, playing at least 1 s
 * and flashing over 3 times a second, its `name`, the worst `rate`, its `duration` and the `least` duration in ms
 * that passes; else `undefined`. Over one iteration's frame pairs in offset order, and the last back to the first
 * when it repeats without `alternate`, a change is a pair whose `bg` luminances (an overlay's composited over each of
 * its `over` colors) differ by 0.1 or more with the darker below 0.8, or whose `opacity` differs by 0.5 or more; flashes a second are changes ÷ 2 ÷ duration. The form is
 * judged at full values and its `reduced` form at reduced values, at the base values and under each theme.
 */
export function flashOf(tokens: Rec, a: MotionLiteral): Readonly<Record<string, string>> | undefined {
  if (a.timeline !== undefined) return undefined;
  const n = a.iterations === undefined ? 1 : a.iterations;
  const all = Object(tokens.keyframes);
  const named = typeof a.name === "string" ? Reflect.get(all, a.name) : undefined;
  const reducedName = isRec(named) && typeof named.reduced === "string" ? named.reduced : undefined;
  const forms: [unknown, boolean][] = [
    [named, false],
    [reducedName === undefined || reducedName === "none" ? undefined : Reflect.get(all, reducedName), true],
  ];
  let worst: { rate: number; least: number } | undefined;
  for (const [k, reduced] of forms)
    for (const set of tokenVariants(tokens)) {
      const each = durationMs(set, a.duration, reduced);
      if (!isRec(k) || each === undefined || each <= 0) continue;
      const plays = n === "infinite" ? Number.POSITIVE_INFINITY : typeof n === "number" ? n * each : 0;
      if (plays < MIN_PLAY_MS) continue;
      const count = changesOf(set, k, a.direction !== "alternate" && n !== 1);
      const rate = count / 2 / (each / 1000);
      if (rate > MAX_PER_SECOND && (worst === undefined || rate > worst.rate))
        worst = { rate, least: Math.ceil((count / 2 / MAX_PER_SECOND) * 1000 - 1e-9) };
    }
  if (worst === undefined) return undefined;
  return {
    name: String(a.name).slice(0, 40),
    rate: String(Math.round(worst.rate * 10) / 10),
    duration: String(a.duration).slice(0, 40),
    least: String(worst.least),
  };
}
