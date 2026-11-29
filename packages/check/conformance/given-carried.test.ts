// Spec: k.given, clause "With `function box<T>(v: T): { value: T }` in `modules/m/box.ts`: `const x = box(save())` followed by `use(x)`, `use` typed `(n: unknown) => void`, is one E1456 at `x`; followed by `await x.value`, none. `const h = new Holder(save())` with `class Holder { constructor(readonly p: Promise<void>) {} }`, followed by `await h.p`, is none, and followed by nothing, one E1456 at `h`."
// Spec: k.given, clause "`const g = signal<Promise<void> | null>(null)` with `g.set(save())` and `const p = g.get()` and `if (p !== null) await p` is no E1456."
// k.given Meeting a type "Where a parameter's type keeps it only through a type parameter of the function called (`hand<T>(x: T)`, `Promise.all`, `Array.from`, `new Box(p)`), the argument is carried on only when the call's result keeps a carrier. The result then stands for the argument: it is judged where it stands, and a name it initializes is a place (k.stored Places)."
// k.given Containers "A `Signal` or `Computed` (k.reactive) of a direct type is direct: a name bound to one is a place, `s.set(p)` gives `p` on, and `s.get()` is a use that keeps the carrier and is judged where it stands."
// The messages are k.stored Refusals': `x`, handed to `use`, is a name with uses; `h`, followed by nothing, a name with no use at all.
// Seed 1337 (the property below). The type pass is on. `box` is a function of `modules/m/box.ts`; `Holder` is declared in `modules/m/a.ts` before the exported `async function f()` that holds the statements; `signal` is `@keel/reactive`'s.
import fc from "fast-check";
import { describe, test } from "vitest";
import { CHECK_CASE_BOUND } from "./check-time.ts";
import {
  A,
  SEED,
  SIGNAL,
  STATEMENT,
  STORED,
  expectDiags,
  expectNone,
  file,
  inFn,
  proj,
  want,
} from "./stored-support.ts";

const BOX = file("modules/m/box.ts", "export function box<T>(v: T): { value: T } {\n  return { value: v }\n}\n");
const boxed = (body: string) => proj(inFn(body, "import { box } from './box.ts'\n"), A, [BOX]);
const HOLDER = "class Holder { constructor(readonly p: Promise<void>) {} }\n";

describe("k.given Meeting a type: a carried argument stands in the call's result", () => {
  test(
    "with `function box<T>(v: T): { value: T }` in `modules/m/box.ts`, `const x = box(save())` followed by `use(x)` is one E1456 at `x`",
    () => {
      expectDiags(boxed("const x = box(save())\nuse(x)"), [want("E1456", "x = box(save())", STORED)]);
    },
    CHECK_CASE_BOUND,
  );

  test(
    "`const x = box(save())` followed by `await x.value`, none",
    () => {
      expectNone(boxed("const x = box(save())\nawait x.value"));
    },
    CHECK_CASE_BOUND,
  );

  test(
    "`const h = new Holder(save())` with `class Holder { constructor(readonly p: Promise<void>) {} }`, followed by `await h.p`, is none",
    () => {
      expectNone(proj(inFn("const h = new Holder(save())\nawait h.p", HOLDER)));
    },
    CHECK_CASE_BOUND,
  );

  test(
    "`const h = new Holder(save())` followed by nothing, one E1456 at `h`",
    () => {
      expectDiags(proj(inFn("const h = new Holder(save())", HOLDER)), [want("E1456", "h = new Holder", STATEMENT)]);
    },
    CHECK_CASE_BOUND,
  );

  test(
    "`const g = signal<Promise<void> | null>(null)` with `g.set(save())` and `const p = g.get()` and `if (p !== null) await p` is no E1456",
    () => {
      const body =
        "const g = signal<Promise<void> | null>(null)\ng.set(save())\nconst p = g.get()\nif (p !== null) await p";
      expectNone(proj(inFn(body, SIGNAL)));
    },
    CHECK_CASE_BOUND,
  );

  test(
    "for any generated depth of `box` calls around `save()`, the name bound to the result is one E1456 at that name when only handed to `use`, and none when the promise inside is awaited",
    () => {
      fc.assert(
        fc.property(fc.integer({ min: 1, max: 4 }), (depth) => {
          const call = `${"box(".repeat(depth)}save()${")".repeat(depth)}`;
          expectDiags(boxed(`const x = ${call}\nuse(x)`), [want("E1456", `x = ${call}`, STORED)], call);
          expectNone(boxed(`const x = ${call}\nawait x${".value".repeat(depth)}`), call);
        }),
        { seed: SEED, numRuns: 4 },
      );
    },
    CHECK_CASE_BOUND,
  );
});
