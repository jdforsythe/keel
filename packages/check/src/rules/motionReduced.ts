import { findingAt } from "../internal/findingAt.ts";
import { isAppPath } from "../internal/isAppPath.ts";
import { motionMessages } from "../internal/motion/motionMessages.ts";
import { motionUses } from "../internal/motion/motionUses.ts";
import { reducedOf } from "../internal/motion/reducedOf.ts";
import { withLook } from "../internal/motion/withLook.ts";
import type { Finding } from "../types/Finding.ts";
import type { RuleDef } from "../types/RuleDef.ts";

const isRec = (v: unknown): v is Readonly<Record<string, unknown>> => typeof v === "object" && v !== null;

/**
 * E1829 (k.motion-rules Checks, WCAG 2.3.3): a literal `transition`, or its literal `look`'s, listing `shift`, `scale` or `rotate` whose `duration`
 * token has a `reduced` above `0ms` (`reducedOf`); one finding per transition, naming its first such prop. No fix:
 * the duration's `reduced` is the designer's to set.
 */
export const motionReduced: RuleDef = {
  code: "E1829",
  message: (f) => motionMessages.E1829(f.data),
  see: "k.motion-rules",
  check: ({ file, ast, artifacts }) => {
    const tokens = artifacts.tokens;
    if (!isAppPath(file.path) || !isRec(tokens) || !/transition|look/.test(file.source)) return [];
    const out: Finding[] = [];
    for (const u of motionUses(ast)) {
      const { transition } = withLook(tokens, u);
      const data = transition === undefined ? undefined : reducedOf(tokens, transition);
      if (data !== undefined) out.push(findingAt(file, u.at, data));
    }
    return out;
  },
};
