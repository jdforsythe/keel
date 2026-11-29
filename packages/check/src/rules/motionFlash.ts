import { findingAt } from "../internal/findingAt.ts";
import { isAppPath } from "../internal/isAppPath.ts";
import { flashOf } from "../internal/motion/flashOf.ts";
import { motionMessages } from "../internal/motion/motionMessages.ts";
import { motionUses } from "../internal/motion/motionUses.ts";
import { withLook } from "../internal/motion/withLook.ts";
import type { Finding } from "../types/Finding.ts";
import type { RuleDef } from "../types/RuleDef.ts";

const isRec = (v: unknown): v is Readonly<Record<string, unknown>> => typeof v === "object" && v !== null;

/**
 * E1830 (k.motion-rules Checks, WCAG 2.3.1): a literal `animate`, or its literal `look`'s, whose keyframes flash over 3 times a second while it plays
 * at least 1 s (`flashOf`). The element is taken as large; a red flash, the area, video, a `Host`'s drawing and a
 * class code toggles are past it. The message names the least duration that passes. No fix.
 */
export const motionFlash: RuleDef = {
  code: "E1830",
  message: (f) => motionMessages.E1830(f.data),
  see: "k.motion-rules",
  check: ({ file, ast, artifacts }) => {
    const tokens = artifacts.tokens;
    if (!isAppPath(file.path) || !isRec(tokens) || !/animate|look/.test(file.source)) return [];
    const out: Finding[] = [];
    for (const u of motionUses(ast)) {
      const { animate } = withLook(tokens, u);
      const data = animate === undefined ? undefined : flashOf(tokens, animate);
      if (data !== undefined) out.push(findingAt(file, u.at, data));
    }
    return out;
  },
};
