// @vitest-environment node
// k.motion-rules, Checks: "judge the props of k.aria Motion and `animate`, at a use (and of the look a `look=\"<name>\"` string attribute names) and in the render check (its classes, a look's among them, and its role's `base` set; k.a11y Claims maps E1828 to 2.2.2, E1829 to 2.3.3, E1830 to 2.3.1)"
// Seed: 1337 (no property: two looks). The look half of motion-render-checks.test.ts. A look's classes reach an element through the compiler (k.ui: `look`
// applies the set's classes), and the package's own suite renders uncompiled components, so this file runs `keel test` (e2e-support.ts's bounded child)
// over a fixture project whose components write `look="<name>"` and whose test renders each with the project's tokens (k.a11y Artifacts under `keel test`).
import { fixedTime } from "@keel/tooling/test-time";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { type Run, cleanup, keel, outcome, project, reasons, suite } from "./e2e-support.ts";
import { manifest as moduleManifest, rootFiles } from "./fixtures/e2e/node-app.ts";

describe("k.motion-rules Checks in the render check: a look's motion props", () => {
  const LOOK_TEST = suite(
    [
      "import { render } from '@keel/testing'",
      "import Spin from '../modules/m/Spin.tsx'",
      "import Lift from '../modules/m/Lift.tsx'",
    ],
    [
      {
        title: "a look animate that plays without end is E1828",
        body: "const e: unknown = (() => { try { render(Spin, { props: {} }).dispose() } catch (x) { return x } })()\nexpect(Reflect.get(Object(e), 'code')).toBe('E1828')",
      },
      {
        title: "a look transition of shift over a reduced 150ms is E1829",
        body: "const e: unknown = (() => { try { render(Lift, { props: {} }).dispose() } catch (x) { return x } })()\nexpect(Reflect.get(Object(e), 'code')).toBe('E1829')",
      },
    ],
  );
  const lookTokens = `import { brandTokens } from '@keel/ui/brand'
import { defineTokens } from '@keel/ui/tokens'
export const tokens = defineTokens({
  ...brandTokens,
  rotate: { full: '1turn' },
  shift: { up: '0 -4px' },
  ease: { out: 'cubic-bezier(0.2, 0, 0, 1)' },
  motion: { ...brandTokens.motion, fast: '120ms', lift: { full: '200ms', reduced: '150ms' } },
  keyframes: { spin: { to: { rotate: 'full' } } },
  look: {
    ...brandTokens.look,
    spinning: { animate: { name: 'spin', duration: 'fast', ease: 'out', iterations: 'infinite' } },
    lifting: { transition: { props: ['shift'], duration: 'lift', ease: 'out' } },
  },
})
`;
  const comp = (name: string, look: string): string =>
    `import { type Infer, s } from '@keel/schema'\nimport { Box } from '@keel/ui'\nexport const Props = s.object({})\nexport default function ${name}(_props: Infer<typeof Props>) {\n  return <Box id="m.${look}" look="${look}">x</Box>\n}\n`;
  let ran: { dir: string; run: Run } | undefined;
  beforeAll(() => {
    const dir = project({
      ...rootFiles("{ web: { modules: ['m'], adapter: 'client' } }"),
      "tokens.ts": lookTokens,
      "modules/m/module.ts": moduleManifest("m"),
      "modules/m/m.contract.ts":
        "import { contract } from '@keel/router/contract'\nexport const m = contract('m', { 'm.home': { path: '/' } })\n",
      "modules/m/routes.ts":
        "import { manifest } from '@keel/router'\nimport Spin from './Spin.tsx'\nimport { m } from './m.contract.ts'\nexport const routes = manifest(m, { 'm.home': { component: Spin, title: () => 'Home' } })\n",
      "modules/m/Spin.tsx": comp("Spin", "spinning"),
      "modules/m/Lift.tsx": comp("Lift", "lifting"),
      "test/look.test.ts": LOOK_TEST.source,
    });
    ran = { dir, run: keel(dir, ["test"]) };
  }, fixedTime(600_000));
  afterAll(cleanup);
  const passedLook = (title: string): void => {
    const line = LOOK_TEST.lines[title];
    expect(line, "the fixture test exists").toBeDefined();
    expect(outcome(ran?.dir ?? "", "test/look.test.ts", line ?? 0, "run.json"), reasons(ran?.run)).toBe("passed");
  };

  it("a rendered `Box` whose look's `animate` plays without end fails with E1828", () => {
    passedLook("a look animate that plays without end is E1828");
  });

  it("a rendered `Box` whose look's `transition` moves `shift` over a `reduced` of `150ms` fails with E1829", () => {
    passedLook("a look transition of shift over a reduced 150ms is E1829");
  });
});
