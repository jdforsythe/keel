import { findingAt } from "../internal/findingAt.ts";
import { isAppPath } from "../internal/isAppPath.ts";
import { durationMs } from "../internal/motion/durationMs.ts";
import { motionUses } from "../internal/motion/motionUses.ts";
import { tokenVariants } from "../internal/motion/tokenVariants.ts";
import { str } from "../internal/str.ts";
import type { Finding } from "../types/Finding.ts";
import type { RuleDef } from "../types/RuleDef.ts";

/** WCAG 2.2.2's bound: motion that plays longer needs a pause (k.motion Checks). */
const LIMIT_MS = 5000;

const isRec = (v: unknown): v is Readonly<Record<string, unknown>> => typeof v === "object" && v !== null;

/**
 * E1828 (k.motion Checks, WCAG 2.2.2): a literal `animate` with no `timeline` that plays over 5 s (`'infinite'`,
 * or `delay + iterations × duration` over 5,000 ms at full values, at the base values or under any theme) on an element whose `paused` is not bound to a
 * signal or computed, at the `animate` attribute. No fix: bind `paused` to a control.
 */
export const motionEndless: RuleDef = {
  code: "E1828",
  message: (f) => {
    const s = str(f.data, "seconds");
    return `animation "${str(f.data, "name")}" plays ${s === "" ? "without end" : `${s} s`} with no paused control`;
  },
  see: "k.motion",
  check: ({ file, ast, artifacts }) => {
    const tokens = artifacts.tokens;
    if (!isAppPath(file.path) || !isRec(tokens) || !file.source.includes("animate")) return [];
    const out: Finding[] = [];
    for (const u of motionUses(ast)) {
      const a = u.animate;
      if (a === undefined || a.timeline !== undefined || u.pausedBound) continue;
      const name = String(a.name ?? "").slice(0, 40);
      if (a.iterations === "infinite") {
        out.push(findingAt(file, u.at, { name }));
        continue;
      }
      const n = a.iterations === undefined ? 1 : a.iterations;
      if (typeof n !== "number") continue;
      // The longest it plays at full values, at the base values or under any theme.
      let total = 0;
      for (const set of tokenVariants(tokens)) {
        const each = durationMs(set, a.duration);
        const delay = a.delay === undefined ? 0 : durationMs(set, a.delay);
        if (each !== undefined && delay !== undefined) total = Math.max(total, delay + n * each);
      }
      if (total > LIMIT_MS) out.push(findingAt(file, u.at, { name, seconds: String(Math.round(total / 100) / 10) }));
    }
    return out;
  },
};
