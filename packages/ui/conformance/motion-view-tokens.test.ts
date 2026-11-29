// k.motion, clause "`view` | `{ page?, share? }`: `page` is `{ duration, ease, out?, in?, back? }`, `back` is `{ out, in }`, `share` is `{ duration, ease }`; `duration` names a `motion` token (`page`'s at most 1000 ms, at full values, at the base values and under each theme: the page takes no pointer input meanwhile; refused at `view.page.duration`, or `themes.<t>.motion.<name>` for a theme's value), `ease` an `ease` token, `out` and `in` `keyframes`"
// Spec: k.motion, clause "With `ease: { out: 'ease-out' }`, `motion: { base: '300ms' }` and `view: { page: { duration: 'base', ease: 'out' } }`, `themes: { calm: { motion: { base: '5s' } } }` fails `TokenSchema` with rule `format` at `themes.calm.motion.base`, `motion: { base: '1.5s' }` fails it at `view.page.duration`, and `themes: { calm: { motion: { base: { full: '800ms', reduced: '0ms' } } } }` is accepted."
// Seed: 1337 (property over the page duration in ms).
// A refusal's rule and path are read from `error.data.issues`; "a format error" is read as rule `format` at a path that begins `view.page` (the spec fixes the rule and the group, not the remainder of the path).
import fc from "fast-check";
import { describe, expect, test } from "vitest";
import { SEED, accepted, issuesOf, refusedAt, withBrand } from "./motion-support.ts";

const KF = {
  opacity: { 0: "0", 1: "1" },
  keyframes: { fade: { from: { opacity: "0" } }, rise: { from: { opacity: "0" }, to: { opacity: "1" } } },
  ease: { out: "cubic-bezier(0.2, 0, 0, 1)" },
};
const tokens = (motion: Record<string, unknown>, view: unknown) => withBrand({ ...KF, motion, view });
const refusedUnderPage = (t: unknown): boolean =>
  (issuesOf(t) ?? []).some((i) => i.rule === "format" && i.path.join(".").startsWith("view.page"));

describe("k.motion Groups: the `view` group", () => {
  test("`page` with `duration`, `ease`, `out`, `in` and `back: { out, in }`, and `share` with `duration` and `ease`, is accepted", () => {
    const t = tokens(
      { fast: "120ms" },
      {
        page: { duration: "fast", ease: "out", out: "fade", in: "rise", back: { out: "rise", in: "fade" } },
        share: { duration: "fast", ease: "out" },
      },
    );
    expect(accepted(t)).toBe(true);
  });

  test("a `page` duration of 1000 ms or less is accepted and one above it is refused with rule `format` under `view.page` (property over ms)", () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 3000 }), (ms) => {
        const t = tokens({ long: `${ms}ms` }, { page: { duration: "long", ease: "out" } });
        if (ms <= 1000) expect(accepted(t)).toBe(true);
        else expect(refusedUnderPage(t)).toBe(true);
      }),
      { seed: SEED, numRuns: 100 },
    );
  });

  test("`1s` is accepted and `1.001s` refused as a `page` duration", () => {
    expect(accepted(tokens({ long: "1s" }, { page: { duration: "long", ease: "out" } }))).toBe(true);
    expect(refusedUnderPage(tokens({ long: "1.001s" }, { page: { duration: "long", ease: "out" } }))).toBe(true);
  });

  test("a `share` duration is not held to 1000 ms", () => {
    expect(accepted(tokens({ long: "3000ms" }, { share: { duration: "long", ease: "out" } }))).toBe(true);
  });

  test("a `duration` that names no `motion` token, an `ease` that names no `ease` token and an `out` that names no keyframes are each refused", () => {
    const ok = { duration: "fast", ease: "out" };
    const m = { fast: "120ms" };
    expect(accepted(tokens(m, { page: { ...ok, duration: "nope" } }))).toBe(false);
    expect(accepted(tokens(m, { page: { ...ok, ease: "nope" } }))).toBe(false);
    expect(accepted(tokens(m, { page: { ...ok, out: "nope" } }))).toBe(false);
  });
});

describe("k.motion Groups: the page cap under themes", () => {
  const PAGE = { ease: { out: "ease-out" }, view: { page: { duration: "base", ease: "out" } } };
  const capped = (motion: unknown, themes?: unknown) =>
    withBrand(themes === undefined ? { ...PAGE, motion } : { ...PAGE, motion, themes });

  test("`themes: { calm: { motion: { base: '5s' } } }` fails `TokenSchema` with rule `format` at `themes.calm.motion.base`", () => {
    expect(refusedAt(capped({ base: "300ms" }, { calm: { motion: { base: "5s" } } }), "themes.calm.motion.base")).toBe(
      true,
    );
  });

  test("`motion: { base: '1.5s' }` fails `TokenSchema` with rule `format` at `view.page.duration`", () => {
    expect(refusedAt(capped({ base: "1.5s" }), "view.page.duration")).toBe(true);
  });

  test("`themes: { calm: { motion: { base: { full: '800ms', reduced: '0ms' } } } }` is accepted", () => {
    expect(accepted(capped({ base: "300ms" }, { calm: { motion: { base: { full: "800ms", reduced: "0ms" } } } }))).toBe(
      true,
    );
  });

  test("a theme's `base` of 1000 ms or less is accepted and one above it is refused at `themes.calm.motion.base` (property over ms)", () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 3000 }), (ms) => {
        const t = capped({ base: "300ms" }, { calm: { motion: { base: `${ms}ms` } } });
        if (ms <= 1000) expect(accepted(t)).toBe(true);
        else expect(refusedAt(t, "themes.calm.motion.base")).toBe(true);
      }),
      { seed: SEED, numRuns: 100 },
    );
  });
});
