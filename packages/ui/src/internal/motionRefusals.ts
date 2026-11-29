import type { MotionValue } from "../types/MotionValue.ts";
import type { TokenRefusal } from "../types/TokenRefusal.ts";
import type { Tokens } from "../types/Tokens.ts";
import { isRecord } from "./isRecord.ts";

/** The props a frame may set and the groups each names a token of (k.values `keyframes`). */
const FRAME_PROPS: Readonly<Record<string, readonly (keyof Tokens)[]>> = {
  opacity: ["opacity"],
  shift: ["shift"],
  scale: ["scale"],
  rotate: ["rotate"],
  bg: ["color", "overlay"],
  fg: ["color", "overlay"],
  shadow: ["shadow"],
};
/** The props that move an element: a reduced form holds none of them. */
const MOVES = ["shift", "scale", "rotate"];
const OFFSET = /^([1-9]\d?)%$/;

const held = (tokens: Tokens, groups: readonly (keyof Tokens)[], name: string): boolean =>
  groups.some((g) => {
    const group = tokens[g];
    return isRecord(group) && Object.hasOwn(group, name);
  });

/** Whether a frame key is `from`, `to` or an integer from 1 to 99 then `%`. */
const isOffset = (k: string): boolean => k === "from" || k === "to" || OFFSET.test(k);

/** The frames of keyframes `k`: every key but `reduced`. */
const framesOf = (k: Readonly<Record<string, unknown>>): [string, unknown][] =>
  Object.entries(k).filter(([key]) => key !== "reduced");

/** Whether keyframes `k` can be a reduced form: it names no reduced form of its own and its frames move nothing. */
function stillForm(k: unknown): boolean {
  if (!isRecord(k)) return false;
  const reduced = k.reduced;
  if (reduced !== undefined && reduced !== "none") return false;
  return framesOf(k).every(([, f]) => isRecord(f) && MOVES.every((m) => f[m] === undefined));
}

/** The refusals of one keyframes token at `["keyframes", name]` (k.values). */
function keyframesRefusals(
  tokens: Tokens,
  all: Readonly<Record<string, unknown>>,
  name: string,
  k: unknown,
): TokenRefusal[] {
  const at = ["keyframes", name];
  if (!isRecord(k)) return [{ path: at, what: "not a keyframes value" }];
  const out: TokenRefusal[] = [];
  const frames = framesOf(k);
  if (frames.length < 1 || frames.length > 12) out.push({ path: at, what: "holds 1 to 12 frames" });
  for (const [key, frame] of frames) {
    const path = [...at, key];
    if (!isOffset(key)) {
      out.push({ path, what: "a frame is from, to or 1% to 99%" });
      continue;
    }
    if (!isRecord(frame)) {
      out.push({ path, what: "a frame sets props to token names" });
      continue;
    }
    for (const [prop, token] of Object.entries(frame)) {
      const groups = FRAME_PROPS[prop];
      if (groups === undefined) out.push({ path: [...path, prop], what: `a frame does not set ${prop}` });
      else if (typeof token !== "string" || !held(tokens, groups, token))
        out.push({ path: [...path, prop], what: `names no ${groups[0] ?? prop} token` });
    }
  }
  const reduced = k.reduced;
  if (reduced !== undefined && reduced !== "none") {
    const path = [...at, "reduced"];
    const target = typeof reduced === "string" && Object.hasOwn(all, reduced) ? all[reduced] : undefined;
    if (typeof reduced !== "string" || target === undefined || reduced === name)
      out.push({ path, what: "names no other keyframes" });
    else if (!stillForm(target))
      out.push({ path, what: `"${reduced}" moves or has its own reduced form; a reduced form moves nothing` });
  }
  return out;
}

/** The longest page transition: the platform takes no pointer input for its length (k.motion Groups). */
const PAGE_MS = 1000;

/**
 * The refusals of the `view` tokens (k.motion Groups): each name a token of its group the tokens hold, and the page
 * transition's duration at most `PAGE_MS` at the base values and under any theme.
 */
function viewRefusals(tokens: Tokens): TokenRefusal[] {
  const view = tokens.view;
  if (view === undefined) return [];
  const out: TokenRefusal[] = [];
  const need = (path: string[], group: keyof Tokens, name: string | undefined): void => {
    if (name !== undefined && !held(tokens, [group], name)) out.push({ path, what: `names no ${group} token` });
  };
  const timing = (at: string[], t: { readonly duration: string; readonly ease: string }): void => {
    need([...at, "duration"], "motion", t.duration);
    need([...at, "ease"], "ease", t.ease);
  };
  if (view.page !== undefined) {
    timing(["view", "page"], view.page);
    const name = view.page.duration;
    // At the base values and under each theme that gives the duration its own value, as E1828 and E1829 judge.
    const over = (d: MotionValue | undefined): boolean => {
      const m = /^([0-9.]+)(m?s)$/.exec(typeof d === "string" ? d : (d?.full ?? ""));
      return (m === null ? 0 : Number(m[1]) * (m[2] === "s" ? 1000 : 1)) > PAGE_MS;
    };
    const what = `is over ${PAGE_MS}ms, and the page takes no pointer input for it`;
    if (over(tokens.motion?.[name])) out.push({ path: ["view", "page", "duration"], what });
    for (const [theme, t] of Object.entries(tokens.themes ?? {}))
      if (t.motion !== undefined && Object.hasOwn(t.motion, name) && over(t.motion[name]))
        out.push({ path: ["themes", theme, "motion", name], what: `${what}: view.page's duration under this theme` });
    need(["view", "page", "out"], "keyframes", view.page.out);
    need(["view", "page", "in"], "keyframes", view.page.in);
    need(["view", "page", "back", "out"], "keyframes", view.page.back?.out);
    need(["view", "page", "back", "in"], "keyframes", view.page.back?.in);
  }
  if (view.share !== undefined) timing(["view", "share"], view.share);
  return out;
}

/** The refusals of the `keyframes` and `view` groups (k.values), in order. */
export function motionRefusals(tokens: Tokens): TokenRefusal[] {
  const out: TokenRefusal[] = [];
  const all = tokens.keyframes ?? {};
  for (const [name, k] of Object.entries(all)) out.push(...keyframesRefusals(tokens, all, name, k));
  out.push(...viewRefusals(tokens));
  return out;
}
