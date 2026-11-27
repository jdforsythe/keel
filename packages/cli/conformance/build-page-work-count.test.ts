// Spec: k.runtime, clause "`keel build` of an app with two component files calling `task` and one calling `effect` has `counts.pageWork` 3 in its summary; with none, 0."
// Seed 1337 (the property below). Spawns the real binary over a temp project (evaluating-fixture.ts) with `--format=json`; the summary is the final `summary` record.
// ASSUMPTION (spec silent): "component files" are `modules/app/*.tsx` default-exporting a component, each rendered by `Home.tsx`; a component file that starts no page work is not counted.
import { testTime } from "@keel/tooling/test-time";
import fc from "fast-check";
import { afterAll, describe, expect, test } from "vitest";
import { keel, lines, makeFixture, removeFixture } from "./evaluating-fixture.ts";

const SLOW = testTime(240_000);
const made: string[] = [];
afterAll(() => {
  for (const d of made) removeFixture(d);
});

const comp = (name: string, kind: "task" | "effect" | "none"): string => {
  const head = kind === "none" ? "" : `import { ${kind} } from "@keel/reactive";\n`;
  const call = kind === "task" ? "  task(ctx, async () => {})\n" : kind === "effect" ? "  effect(() => {})\n" : "";
  return `${head}import type { Ctx } from "@keel/ctx";\nimport { Text } from "@keel/ui";\nexport default function ${name}(props: object, ctx: Ctx) {\n  void props; void ctx\n${call}  return <Text>${name}</Text>\n}\n`;
};
const home = (names: readonly string[]): string =>
  `${names.map((n) => `import ${n} from "./${n}.tsx";`).join("\n")}\nimport { Box } from "@keel/ui";\nexport default function Home() {\n  return <Box>${names.map((n) => `<${n} />`).join("")}</Box>\n}\n`;

function pageWorkOf(kinds: readonly ("task" | "effect" | "none")[]): unknown {
  const names = kinds.map((_, i) => `C${String(i)}`);
  const files: Record<string, string> = { "Home.tsx": home(names) };
  kinds.forEach((k, i) => {
    files[`C${String(i)}.tsx`] = comp(`C${String(i)}`, k);
  });
  const dir = makeFixture("node", files);
  made.push(dir);
  const r = keel(dir, "build", "--format=json");
  expect(r.status, `${r.stdout.slice(0, 400)} ${r.stderr.slice(0, 400)}`).toBe(0);
  const records = lines(r.stdout).map((l): unknown => JSON.parse(l));
  const summary = records
    .filter((x) => typeof x === "object" && x !== null && Reflect.get(x, "kind") === "summary")
    .at(-1);
  const counts: unknown = typeof summary === "object" && summary !== null ? Reflect.get(summary, "counts") : undefined;
  return typeof counts === "object" && counts !== null ? Reflect.get(counts, "pageWork") : undefined;
}

describe("k.runtime Page work: `counts.pageWork` in the build summary", () => {
  test(
    "`keel build` of an app with two component files calling `task` and one calling `effect` has `counts.pageWork` 3 in its summary",
    () => {
      expect(pageWorkOf(["task", "task", "effect"])).toBe(3);
    },
    SLOW,
  );

  test(
    "`keel build` of an app with no component calling `task` or `effect` has `counts.pageWork` 0",
    () => {
      expect(pageWorkOf(["none", "none"])).toBe(0);
    },
    SLOW,
  );

  test(
    "for a generated mix of components, `counts.pageWork` is the number of component files calling `effect` or `task`",
    () => {
      fc.assert(
        fc.property(
          fc.array(fc.constantFrom<("task" | "effect" | "none")[]>("task", "effect", "none"), {
            minLength: 1,
            maxLength: 4,
          }),
          (kinds) => {
            expect(pageWorkOf(kinds)).toBe(kinds.filter((k) => k !== "none").length);
          },
        ),
        { seed: 1337, numRuns: 2 },
      );
    },
    SLOW * 2,
  );
});
