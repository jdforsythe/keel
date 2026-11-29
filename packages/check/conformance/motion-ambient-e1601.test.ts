// Spec: k.motion-rules, clause "`requestAnimationFrame(f)` in a component file is one E1601 whose message names `frames(ctx, step)`, and in a host element code file one naming `out.frame(step)`; `matchMedia('(prefers-reduced-motion: reduce)')` is one E1601 naming `appearance(ctx).reduced()`."
// Seed: 1337 (a property over the callee's argument).
// Assumed: "a host element code file" is a file a `code` prop's `import()` names (as host-element-e1825.test.ts writes it); each message is read as holding the named replacement.
import { check } from "@keel/check";
import fc from "fast-check";
import { describe, expect, test } from "vitest";
import { SEED } from "./support.ts";

const e1601 = (files: { path: string; source: string }[]) =>
  check(files, { types: false }).diagnostics.filter((d) => d.code === "E1601");
const COMPONENT = (body: string): string =>
  `import { Box } from '@keel/ui'\nexport default function C() { ${body}; return <Box id="c">x</Box> }\n`;
const HOST = `import { s } from '@keel/schema'
import { Host } from '@keel/ui'
const In = s.object({ n: s.number() })
export default function C() { return <Host id="c.h" role="img" label="L" input={In} value={{ n: 1 }} code={() => import('./chart.ts').then((m) => m.chart)} /> }
`;
const chart = (body: string): string =>
  `export const chart = { mount(node: unknown, value: unknown, out: unknown) { ${body} } }\n`;

describe("k.ctx Rules: requestAnimationFrame and matchMedia", () => {
  test("`requestAnimationFrame(f)` in a component file is one E1601 whose message names `frames(ctx, step)`", () => {
    const d = e1601([{ path: "C.tsx", source: COMPONENT("requestAnimationFrame(() => {})") }]);
    expect(d).toHaveLength(1);
    expect(d[0]?.message).toContain("frames(ctx, step)");
  });

  test("`requestAnimationFrame(f)` in a host element code file is one E1601 whose message names `out.frame(step)`", () => {
    const d = e1601([
      { path: "C.tsx", source: HOST },
      { path: "chart.ts", source: chart("requestAnimationFrame(() => {})") },
    ]);
    expect(d).toHaveLength(1);
    expect(d[0]?.message).toContain("out.frame(step)");
  });

  test("`matchMedia('(prefers-reduced-motion: reduce)')` is one E1601 whose message names `appearance(ctx).reduced()`", () => {
    const d = e1601([{ path: "C.tsx", source: COMPONENT("matchMedia('(prefers-reduced-motion: reduce)')") }]);
    expect(d).toHaveLength(1);
    expect(d[0]?.message).toContain("appearance(ctx).reduced()");
  });

  test("any media query string given to `matchMedia` is one E1601 (property)", () => {
    fc.assert(
      fc.property(fc.constantFrom("(min-width: 600px)", "(prefers-color-scheme: dark)", "(hover: hover)"), (q) => {
        expect(e1601([{ path: "C.tsx", source: COMPONENT(`matchMedia('${q}')`) }])).toHaveLength(1);
      }),
      { seed: SEED, numRuns: 10 },
    );
  });
});
