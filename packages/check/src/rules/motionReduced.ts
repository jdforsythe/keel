import { findingAt } from "../internal/findingAt.ts";
import { isAppPath } from "../internal/isAppPath.ts";
import { durationMs } from "../internal/motion/durationMs.ts";
import { motionUses } from "../internal/motion/motionUses.ts";
import { tokenVariants } from "../internal/motion/tokenVariants.ts";
import { str } from "../internal/str.ts";
import type { Finding } from "../types/Finding.ts";
import type { RuleDef } from "../types/RuleDef.ts";

/** The props that move an element (k.motion Checks). */
const MOVES = ["shift", "scale", "rotate"];

const isRec = (v: unknown): v is Readonly<Record<string, unknown>> => typeof v === "object" && v !== null;

/**
 * E1829 (k.motion Checks, WCAG 2.3.3): a literal `transition` listing `shift`, `scale` or `rotate` whose
 * `duration` token has a `reduced` above `0ms`, at the base values or under any theme, so it still moves under
 * reduced motion; one finding per transition,
 * naming its first such prop. No fix: the duration's `reduced` is the designer's to set.
 */
export const motionReduced: RuleDef = {
  code: "E1829",
  message: (f) =>
    `${str(f.data, "prop")} moves for ${str(f.data, "reduced")} under reduced motion; give "${str(f.data, "duration")}" reduced 0ms`,
  see: "k.motion",
  check: ({ file, ast, artifacts }) => {
    const tokens = artifacts.tokens;
    if (!isAppPath(file.path) || !isRec(tokens) || !file.source.includes("transition")) return [];
    const out: Finding[] = [];
    for (const u of motionUses(ast)) {
      const t = u.transition;
      const props = t?.props;
      if (t === undefined || !Array.isArray(props)) continue;
      const prop = props.find((p) => MOVES.includes(p));
      if (prop === undefined) continue;
      // The base values first, then each theme's: the first that moves is the one named.
      for (const set of tokenVariants(tokens)) {
        const reduced = durationMs(set, t.duration, true);
        if (reduced === undefined || reduced <= 0) continue;
        const motion = Reflect.get(Object(set.motion), String(t.duration));
        const text = isRec(motion) ? String(motion.reduced) : `${reduced}ms`;
        out.push(findingAt(file, u.at, { prop, reduced: text, duration: String(t.duration).slice(0, 40) }));
        break;
      }
    }
    return out;
  },
};
