// @vitest-environment happy-dom
// k.motion-rules, Checks: "judge the props of k.aria Motion and `animate`, at a use (and of the look a `look=\"<name>\"` string attribute names) and in the render check (its classes, a look's among them, and its role's `base` set; k.a11y Claims maps E1828 to 2.2.2, E1829 to 2.3.3, E1830 to 2.3.1)"
// Seed: 1337 (property over the iteration counts).
// The render check is the harness's (k.a11y Render checks): a `render` or `renderRoute` given `artifacts: { tokens }` (k.a11y Artifacts) fails with the code, as
// a11y-render-contrast.test.ts reads E1804. The motion values are the k.motion-rules Conformance ones: `spin` (`to: { rotate: 'full' }`) at `fast` (120 ms)
// with `iterations: 'infinite'` (E1828), a `transition` of `shift` over `lift` (reduced `150ms`, E1829), `blink` (`text` to `surface`) at `d` (200 ms,
// E1830). Each is given on the element and through the `button` `base` set of a rendered `Button`; through a `look`: motion-render-checks-look.test.ts.
// Not asserted: the static build ("the static build" is named in no k.motion-rules sentence; the render check is the harness's).
import { signal } from "@keel/reactive";
import { manifest } from "@keel/router";
import { contract } from "@keel/router/contract";
import { s } from "@keel/schema";
import { render, renderRoute } from "@keel/testing";
import { Box, Button } from "@keel/ui";
import { brandTokens } from "@keel/ui/brand";
import { defineTokens } from "@keel/ui/tokens";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { SEED, codeOf, messageOf, simCtx, thrown } from "./fixtures.ts";

const SPIN = { name: "spin", duration: "fast", ease: "out", iterations: "infinite" };
const LIFT = { props: ["shift"], duration: "lift", ease: "out" };
const BLINK = { name: "blink", duration: "d", ease: "out", iterations: "infinite" };

const tokensWith = (extra: Readonly<Record<string, unknown>>) =>
  defineTokens(
    JSON.parse(
      JSON.stringify({
        ...brandTokens,
        rotate: { full: "1turn" },
        shift: { up: "0 -4px" },
        ease: { out: "cubic-bezier(0.2, 0, 0, 1)" },
        motion: { ...brandTokens.motion, fast: "120ms", d: "200ms", lift: { full: "200ms", reduced: "150ms" } },
        keyframes: { spin: { to: { rotate: "full" } }, blink: { from: { bg: "text" }, to: { bg: "surface" } } },
        ...extra,
      }),
    ),
  );

const comp = (body: () => Node) => Object.assign(body, { Props: s.object({}) });
const boxWith = (props: Readonly<Record<string, unknown>>, paused: boolean) =>
  comp(() => {
    const stopped = signal(false);
    return Box({ id: "moving", children: "x", ...props, ...(paused ? { paused: stopped } : {}) });
  });
const run = (c: ReturnType<typeof comp>, tokens: ReturnType<typeof tokensWith>) =>
  thrown(async () => render(c, { props: {}, ctx: simCtx(), artifacts: { tokens } }).dispose());

describe("k.motion-rules Checks in the render check: an element's own motion props", () => {
  it('a rendered `Box` whose `animate` plays without end with no `paused` fails with E1828 `animation "spin" plays without end with no paused control`', async () => {
    const e = await run(boxWith({ animate: SPIN }, false), tokensWith({}));
    expect(codeOf(e)).toBe("E1828");
    expect(messageOf(e)).toContain('animation "spin" plays without end with no paused control');
  });

  it("with `paused` bound to a signal it passes", async () => {
    expect(await run(boxWith({ animate: SPIN }, true), tokensWith({}))).toBeUndefined();
  });

  it('a rendered `Box` whose `transition` moves `shift` over a `reduced` of `150ms` fails with E1829 `shift moves for 150ms under reduced motion; give "lift" reduced 0ms`', async () => {
    const e = await run(boxWith({ transition: LIFT }, false), tokensWith({}));
    expect(codeOf(e)).toBe("E1829");
    expect(messageOf(e)).toContain('shift moves for 150ms under reduced motion; give "lift" reduced 0ms');
  });

  it('a rendered `Box` with `paused` whose `animate` flashes 5 times a second fails with E1830 `animation "blink" flashes 5 times a second; at most 3: slow "d" to 334ms or more`', async () => {
    const e = await run(boxWith({ animate: BLINK }, true), tokensWith({}));
    expect(codeOf(e)).toBe("E1830");
    expect(messageOf(e)).toContain('animation "blink" flashes 5 times a second; at most 3: slow "d" to 334ms or more');
  });

  it("a rendered `animate` fails with E1828 exactly when `iterations` times 120 ms is over 5,000 ms (property)", async () => {
    await fc.assert(
      fc.asyncProperty(fc.integer({ min: 1, max: 100 }), async (n) => {
        const e = await run(boxWith({ animate: { ...SPIN, iterations: n } }, false), tokensWith({}));
        if (n * 120 > 5000) expect(codeOf(e)).toBe("E1828");
        else expect(e).toBeUndefined();
      }),
      { seed: SEED, numRuns: 25 },
    );
  });
});

describe("k.motion-rules Checks in the render check: the role's `base` set", () => {
  const button = comp(() => Button({ id: "go", onClick: () => undefined, children: "Go" }));
  const based = (set: Readonly<Record<string, unknown>>) =>
    tokensWith({ base: { ...brandTokens.base, button: { ...brandTokens.base.button, ...set } } });

  it("a rendered `Button` whose `base.button` `animate` plays without end fails with E1828", async () => {
    expect(codeOf(await run(button, based({ animate: SPIN })))).toBe("E1828");
  });

  it("a rendered `Button` whose `base.button` `transition` moves `shift` over a `reduced` of `150ms` fails with E1829", async () => {
    expect(codeOf(await run(button, based({ transition: LIFT })))).toBe("E1829");
  });

  it("with neither, it passes", async () => {
    expect(await run(button, based({}))).toBeUndefined();
  });
});

describe("k.motion-rules Checks in the render check: a `renderRoute` page", () => {
  const mc = contract("mc", { "mc.page": { path: "/mc" } });
  const routes = manifest(mc, {
    "mc.page": {
      component: () =>
        Box({
          id: "mc.moving",
          animate: { name: "spin", duration: "fast", ease: "out", iterations: "infinite" },
          children: "x",
        }),
      title: () => "Motion",
    },
  });

  it("a `renderRoute` page holding an `animate` that plays without end with no `paused` fails with E1828", async () => {
    const e = await thrown(async () =>
      (await renderRoute("mc.page", { routes, ctx: simCtx(), artifacts: { tokens: tokensWith({}) } })).dispose(),
    );
    expect(codeOf(e)).toBe("E1828");
  });
});
