// Spec: k.stored, clause "`export const ready = save()` alone in `modules/m/ready.ts` is one E1456 at `ready`, message `promise exported, never awaited here: export a function that returns it`, whatever file imports it; `export const last = rr()` is one E1453, message `Result exported, failure not read here: export a function that returns it`; `const started = save()` with `export const ready = () => started` is none."
// Spec: k.stored, clause "`class Q { private items: Promise<void>[] = []; add() { this.items.push(save()) } }` is one E1456 at `items`, and with a method `async drain() { await Promise.all(this.items) }` and `export class Q`, none; `class B { protected items: Promise<void>[] = [] }` not exported, with `class C extends B { async drain() { await Promise.all(this.items) } }` exported in the same file, is none; `export class B` with that `protected` field and no reader is none."
// k.stored Exports "An exported place is judged in its own file, and a use in an importing file does not count."
// Seed 1337 (the property below). The type pass is on. Fixtures are the clause's source text, after the declarations of stored-support.ts.
// "Whatever file imports it" is asserted with no importer, with one that awaits the export and with one that never reads it. The exported `Result` is asserted at `last`, the place's name where it is declared (k.stored Refusals).
import fc from "fast-check";
import { describe, test } from "vitest";
import { CHECK_CASE_BOUND } from "./check-time.ts";
import {
  EXPORTED,
  STORED,
  type Files,
  RESULT_EXPORTED,
  SEED,
  TAKEN,
  expectDiags,
  expectNone,
  file,
  manifest,
  proj,
  top,
  want,
} from "./stored-support.ts";

const READY = "modules/m/ready.ts";
/** `ready.ts` last, so a `Want` reads it; the importer, if any, before it. */
const withImporter = (source: string, importer?: string): Files => [
  manifest(),
  ...(importer === undefined ? [] : [file("modules/m/b.ts", importer)]),
  file(READY, source),
];
const IMPORTERS: readonly (readonly [string, string | undefined])[] = [
  ["no file imports it", undefined],
  [
    "a file that awaits it imports it",
    "import { ready } from './ready.ts'\nexport async function g(): Promise<void> {\n  await ready\n}\n",
  ],
  ["a file that never reads it imports it", "import { ready } from './ready.ts'\nexport const n = typeof ready\n"],
];

describe("k.stored Exports: an exported place is judged in its own file", () => {
  for (const [name, importer] of IMPORTERS) {
    test(
      `\`export const ready = save()\` alone in \`modules/m/ready.ts\` is one E1456 at \`ready\`, message \`${EXPORTED}\`, whatever file imports it: ${name}`,
      () => {
        expectDiags(withImporter(top("export const ready = save()"), importer), [
          want("E1456", "ready = save()", EXPORTED),
        ]);
      },
      CHECK_CASE_BOUND,
    );
  }

  test(
    `\`export const last = rr()\` is one E1453, message \`${RESULT_EXPORTED}\``,
    () => {
      expectDiags(proj(top("export const last = rr()"), READY), [want("E1453", "last = rr()", RESULT_EXPORTED)]);
    },
    CHECK_CASE_BOUND,
  );

  test(
    "`const started = save()` with `export const ready = () => started` is none",
    () => {
      expectNone(proj(top("const started = save()\nexport const ready = () => started"), READY));
    },
    CHECK_CASE_BOUND,
  );

  test(
    "for any generated export name, an exported promise is one E1456 at its name with the export's message, and the same promise behind an exported function is none",
    () => {
      const name = fc.stringMatching(/^[a-z]{3,8}$/).filter((n) => !TAKEN.includes(n) && n !== "started");
      fc.assert(
        fc.property(name, (n) => {
          expectDiags(proj(top(`export const ${n} = save()`), READY), [want("E1456", `${n} = save()`, EXPORTED)], n);
          expectNone(proj(top(`const started = save()\nexport const ${n} = () => started`), READY), n);
        }),
        { seed: SEED, numRuns: 6 },
      );
    },
    CHECK_CASE_BOUND,
  );
});

describe("k.stored Places: a class field of direct type", () => {
  test(
    `\`class Q { private items: Promise<void>[] = []; add() { this.items.push(save()) } }\` is one E1456 at \`items\`, message \`${STORED}\``,
    () => {
      expectDiags(proj(top("class Q { private items: Promise<void>[] = []; add() { this.items.push(save()) } }")), [
        want("E1456", "items: Promise<void>[]", STORED),
      ]);
    },
    CHECK_CASE_BOUND,
  );

  test(
    "with a method `async drain() { await Promise.all(this.items) }` and `export class Q`, none",
    () => {
      expectNone(
        proj(
          top(
            "export class Q { private items: Promise<void>[] = []; add() { this.items.push(save()) }; async drain() { await Promise.all(this.items) } }",
          ),
        ),
      );
    },
    CHECK_CASE_BOUND,
  );

  test(
    "`class B { protected items: Promise<void>[] = [] }` not exported, with `class C extends B { async drain() { await Promise.all(this.items) } }` exported in the same file, is none",
    () => {
      expectNone(
        proj(
          top(
            "class B { protected items: Promise<void>[] = [] }\nexport class C extends B { async drain() { await Promise.all(this.items) } }",
          ),
        ),
      );
    },
    CHECK_CASE_BOUND,
  );

  test(
    "`export class B` with that `protected` field and no reader is none",
    () => {
      expectNone(proj(top("export class B { protected items: Promise<void>[] = [] }")));
    },
    CHECK_CASE_BOUND,
  );
});
