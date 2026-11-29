import { findingAt } from "../internal/findingAt.ts";
import { isAppPath } from "../internal/isAppPath.ts";
import { endlessOf } from "../internal/motion/endlessOf.ts";
import { motionMessages } from "../internal/motion/motionMessages.ts";
import { motionUses } from "../internal/motion/motionUses.ts";
import { withLook } from "../internal/motion/withLook.ts";
import type { Finding } from "../types/Finding.ts";
import type { RuleDef } from "../types/RuleDef.ts";

const isRec = (v: unknown): v is Readonly<Record<string, unknown>> => typeof v === "object" && v !== null;

/**
 * E1828 (k.motion-rules Checks, WCAG 2.2.2): a literal `animate`, or its literal `look`'s, that plays over 5 s (`endlessOf`) on an element whose
 * `paused` is not bound to a signal or computed, at the `animate` attribute. No fix: bind `paused` to a control.
 */
export const motionEndless: RuleDef = {
  code: "E1828",
  message: (f) => motionMessages.E1828(f.data),
  see: "k.motion-rules",
  check: ({ file, ast, artifacts }) => {
    const tokens = artifacts.tokens;
    if (!isAppPath(file.path) || !isRec(tokens) || !/animate|look/.test(file.source)) return [];
    const out: Finding[] = [];
    for (const u of motionUses(ast)) {
      const { animate } = withLook(tokens, u);
      if (animate === undefined || u.pausedBound) continue;
      const data = endlessOf(tokens, animate);
      if (data !== undefined) out.push(findingAt(file, u.at, data));
    }
    return out;
  },
};
