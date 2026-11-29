import { contrast } from "@keel/ui/css";
import { findingAt } from "../internal/findingAt.ts";
import { isAppPath } from "../internal/isAppPath.ts";
import { durationMs } from "../internal/motion/durationMs.ts";
import { motionUses } from "../internal/motion/motionUses.ts";
import { str } from "../internal/str.ts";
import type { Finding } from "../types/Finding.ts";
import type { RuleDef } from "../types/RuleDef.ts";

type Rec = Readonly<Record<string, unknown>>;
const isRec = (v: unknown): v is Rec => typeof v === "object" && v !== null;

/** WCAG 2.3.1's general flash: at most 3 a second, judged once the animation plays for 1 s (k.runtime Motion checks). */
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

/** The luminances a color token has, one per scheme value. */
function luminances(tokens: Rec, name: unknown): number[] {
  const v = typeof name === "string" ? Reflect.get(Object(tokens.color), name) : undefined;
  const values = typeof v === "string" ? [v] : isRec(v) ? [v.light, v.dark] : [];
  return values.flatMap((c) => {
    const l = typeof c === "string" ? luminance(c) : undefined;
    return l === undefined ? [] : [l];
  });
}

/** An opacity token's number, or `undefined`. */
const opacityOf = (tokens: Rec, name: unknown): number | undefined => {
  const v = typeof name === "string" ? Reflect.get(Object(tokens.opacity), name) : undefined;
  return typeof v === "string" ? Number(v) : undefined;
};

/** Whether the pair of frames `a`, `b` is a change: `bg` luminances 0.1 apart with the darker below 0.8, or `opacity` 0.5 apart. */
function changes(tokens: Rec, a: Rec, b: Rec): boolean {
  const la = luminances(tokens, a.bg);
  const lb = luminances(tokens, b.bg);
  const bg = la.some((x, i) => {
    const y = lb[i] ?? lb[0];
    return y !== undefined && Math.abs(x - y) >= 0.1 && Math.min(x, y) < 0.8;
  });
  const oa = opacityOf(tokens, a.opacity);
  const ob = opacityOf(tokens, b.opacity);
  return bg || (oa !== undefined && ob !== undefined && Math.abs(oa - ob) >= 0.5);
}

const offset = (k: string): number => (k === "from" ? 0 : k === "to" ? 100 : Number.parseInt(k, 10));

/**
 * E1830 (k.runtime Motion checks, WCAG 2.3.1): a literal `animate` whose keyframes flash over 3 times a second while it
 * plays at least 1 s. Over one iteration's frame pairs in offset order, and the last back to the first when it repeats
 * without `alternate`, a change is a pair whose `bg` luminances differ by 0.1 or more with the darker below 0.8, or
 * whose `opacity` differs by 0.5 or more; flashes a second are changes ÷ 2 ÷ duration. The element is taken as large;
 * a red flash, the area, video, a `Host`'s drawing and a class code toggles are past it. No fix.
 */
export const motionFlash: RuleDef = {
  code: "E1830",
  message: (f) => `animation "${str(f.data, "name")}" flashes ${str(f.data, "rate")} times a second; at most 3`,
  see: "k.runtime",
  check: ({ file, ast, artifacts }) => {
    const tokens = artifacts.tokens;
    if (!isAppPath(file.path) || !isRec(tokens) || !file.source.includes("animate")) return [];
    const out: Finding[] = [];
    for (const u of motionUses(ast)) {
      const a = u.animate;
      if (a === undefined || a.timeline !== undefined) continue;
      const k = typeof a.name === "string" ? Reflect.get(Object(tokens.keyframes), a.name) : undefined;
      const each = durationMs(tokens, a.duration);
      if (!isRec(k) || each === undefined || each <= 0) continue;
      const n = a.iterations === undefined ? 1 : a.iterations;
      const plays = n === "infinite" ? Number.POSITIVE_INFINITY : typeof n === "number" ? n * each : 0;
      if (plays < MIN_PLAY_MS) continue;
      const frames = Object.entries(k)
        .flatMap(([key, f]): [string, Rec][] => (key === "reduced" || !isRec(f) ? [] : [[key, f]]))
        .sort((x, y) => offset(x[0]) - offset(y[0]))
        .map(([, f]) => f);
      const wraps = a.direction !== "alternate" && n !== 1 && frames.length > 1;
      const pairs = frames.slice(1).map((f, i): [Rec, Rec] => [frames[i] ?? {}, f]);
      const last = frames.at(-1);
      const first = frames[0];
      if (wraps && last !== undefined && first !== undefined) pairs.push([last, first]);
      const count = pairs.filter(([x, y]) => changes(tokens, x, y)).length;
      const rate = count / 2 / (each / 1000);
      if (rate > MAX_PER_SECOND)
        out.push(
          findingAt(file, u.at, { name: String(a.name).slice(0, 40), rate: String(Math.round(rate * 10) / 10) }),
        );
    }
    return out;
  },
};
