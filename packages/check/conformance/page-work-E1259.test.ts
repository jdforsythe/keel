// Spec: k.runtime, clause "A route level whose component calls `task(ctx, work)` and returns `null` answers as a throw whose message starts with `E1259` and names the component, and `keel check` reports one E1259 at the component's name."
// Seed 1337 (the property below). The type pass is on. The throw half is asserted in packages/server/conformance/page-work-island.test.ts. Fixtures are source text of an in-memory project: a `node` deployable listing module `m`, whose `routes.ts` binds the component `modules/m/Clock.tsx` as the component of its one route level.
// ASSUMPTION (spec silent): "a route level whose component ... returns `null`" is a component bound in a manifest's route entry; the component's file is `Clock.tsx` with `export default function Clock`; "at the component's name" is the line and column of `Clock` in `function Clock`. A component that returns an element, or that starts no page work, is none.
// ASSUMPTION (spec silent): the manifest is written with `manifest(contract(...), { id: { component } })` as k.router's Manifest paragraph does.
import { check } from "@keel/check";
import fc from "fast-check";
import { describe, expect, test } from "vitest";
import { topologyOf } from "./boundary-support.ts";
import { CHECK_CASE_BOUND } from "./check-time.ts";
import { type Files, manifestFile } from "./module-support.ts";
import { SEED } from "./support.ts";

const file = (path: string, source: string): Files[number] => ({ path, source });
const ROUTES = `import { manifest } from '@keel/router'
import { contract } from '@keel/router/contract'
import Clock from './Clock.tsx'
const c = contract('m', { 'm.page': { path: '/' } })
export const routes = manifest(c, { 'm.page': { component: Clock } })
`;
const clock = (call: "task" | "effect", returns: string): string => {
  const start = call === "task" ? "task(ctx, async () => {})" : "effect(() => {})";
  return `import { ${call} } from '@keel/reactive'\nimport type { Ctx } from '@keel/ctx'\nimport { Text } from '@keel/ui'\nexport default function Clock(props: object, ctx: Ctx) {\n  ${start}\n  return ${returns}\n}\n`;
};
const project = (source: string): Files => [
  topologyOf({ web: { modules: ["m"], adapter: "node" } }),
  manifestFile({ id: "m" }),
  file("modules/m/routes.ts", ROUTES),
  file("modules/m/Clock.tsx", source),
];
const e1259 = (source: string) => check(project(source), {}).diagnostics.filter((d) => d.code === "E1259");
const at = (source: string, needle: string): { line: number; col: number } => {
  const lines = source.split("\n");
  const line = lines.findIndex((l) => l.includes(needle));
  return { line: line + 1, col: (lines[line] ?? "").indexOf(needle) + 1 };
};

describe("k.runtime Page work: E1259 at check", () => {
  test(
    "`keel check` reports one E1259 at the component's name for a route level whose component calls `task(ctx, work)` and returns `null`",
    () => {
      const src = clock("task", "null");
      const d = e1259(src);
      expect(d).toHaveLength(1);
      expect(d[0]?.path).toBe("modules/m/Clock.tsx");
      expect({ line: d[0]?.line, col: d[0]?.col }).toEqual(at(src, "Clock("));
    },
    CHECK_CASE_BOUND,
  );

  test(
    "the same component returning an element is no E1259",
    () => {
      expect(e1259(clock("task", "<Text>tick</Text>"))).toEqual([]);
    },
    CHECK_CASE_BOUND,
  );

  test(
    "for either page-work call, a component returning `null` is one E1259 and one returning an element none",
    () => {
      fc.assert(
        fc.property(fc.constantFrom<("task" | "effect")[]>("task", "effect"), (call) => {
          expect(e1259(clock(call, "null")), call).toHaveLength(1);
          expect(e1259(clock(call, "<Text>t</Text>")), call).toEqual([]);
        }),
        { seed: SEED, numRuns: 4 },
      );
    },
    CHECK_CASE_BOUND,
  );
});
