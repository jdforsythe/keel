// k.stored Places "A `declare`d name is no place, and a place this code never stores into is not reported: nothing can be dropped."
// k.given Lost "A use of a place in such a position is not reported there: it reads nothing (k.stored Reads), so `const p = save()` with `void p` is one E1456, at `p`."
// k.given Parameters "A constructor's parameter property (`constructor(readonly p: Promise<void>)`) is no place: the instance holds it, and the name bound to the `new` is the place."
// k.failures Sinks "a `Result` or a promise of one (its `err`; the failed half alone too, a `Result` narrowed by `!r.ok` or `find`'s `Err | undefined`)"; k.given Parameters "a parameter whose written type is direct is a place".
// k.stored Used functions "A read counts in the function that declares its place, a module's top level for a module's name, or in a used function inside it."
// k.stored Refusals "A name or field with uses: `promise stored, never awaited: await it, return it or give it to an owner`"; k.given's parameter messages.
// Seed 1337 (the property below). The type pass is on. Fixtures are source text of `modules/m/a.ts` after the declarations of stored-support.ts.
// The failed half is written `Extract<Result<…>, { ok: false }>`, the member `err` makes (k.errors Conformance: `err(e)` is `{ ok: false, error: e }`).
import fc from "fast-check";
import { describe, test } from "vitest";
import { CHECK_CASE_BOUND } from "./check-time.ts";
import {
  PARAMETER,
  R,
  RESULT_PARAMETER,
  SEED,
  STORED,
  TAKEN,
  expectDiags,
  expectNone,
  inFn,
  proj,
  top,
  want,
} from "./stored-support.ts";

const ERR = `Extract<${R}, { ok: false }>`;

describe("k.stored Places: what is no place", () => {
  test(
    "a `declare`d name is no place: `declare const ps: Promise<void>[]` with `ps.push(save())` is no E1456",
    () => {
      expectNone(proj(inFn("ps.push(save())", "declare const ps: Promise<void>[]\n")));
    },
    CHECK_CASE_BOUND,
  );

  test(
    "a `declare`d name is no place: `declare let last: Promise<void> | undefined` with `last = save()` is no E1456",
    () => {
      expectNone(proj(inFn("last = save()", "declare let last: Promise<void> | undefined\n")));
    },
    CHECK_CASE_BOUND,
  );

  test(
    "a constructor's parameter property is no place: `export class Holder { constructor(readonly p: Promise<void>) {} }` is no E1456",
    () => {
      expectNone(proj(top("export class Holder { constructor(readonly p: Promise<void>) {} }")), "readonly");
      expectNone(proj(top("export class Holder { constructor(private readonly p: Promise<void>) {} }")), "private");
    },
    CHECK_CASE_BOUND,
  );

  test(
    `a parameter that is not a parameter property stays a place: \`export class Holder { constructor(p: Promise<void>) {} }\` is one E1456 at \`p\`, message \`${PARAMETER}\``,
    () => {
      expectDiags(proj(top("export class Holder { constructor(p: Promise<void>) {} }")), [
        want("E1456", "p: Promise<void>) {}", PARAMETER),
      ]);
    },
    CHECK_CASE_BOUND,
  );
});

describe("k.given Lost: a use in a position that reads nothing is reported at the place", () => {
  test(
    `\`const p = save()\` with \`void p\` is one E1456, at \`p\`, message \`${STORED}\``,
    () => {
      expectDiags(proj(inFn("const p = save()\nvoid p")), [want("E1456", "p = save()", STORED)]);
    },
    CHECK_CASE_BOUND,
  );
});

describe("k.failures Sinks: the failed half of a `Result` is a `Result`", () => {
  test(
    `a parameter typed \`${ERR}\` read only through \`ok\` is one E1453 at its name, message \`${RESULT_PARAMETER}\`, and one that reads \`error\` is none`,
    () => {
      expectDiags(proj(top(`export function failed(e: ${ERR}) { return e.ok }`)), [
        want("E1453", `e: ${ERR}`, RESULT_PARAMETER),
      ]);
      expectNone(proj(top(`export function failed(e: ${ERR}) { return e.error }`)));
    },
    CHECK_CASE_BOUND,
  );
});

describe("k.stored Used functions: a read counts in the function that declares its place, or in a used function inside it", () => {
  const STORE = "const ps: Promise<void>[] = []\nps.push(save())";

  test(
    "a read in the function that declares the place counts whether or not that function is used: a never-called `async function g()` that stores into `ps` and runs `await Promise.all(ps)` is no E1456",
    () => {
      expectNone(proj(top(`async function g() {\n${STORE}\nawait Promise.all(ps)\n}`)));
    },
    CHECK_CASE_BOUND,
  );

  test(
    "a read in a function inside it counts where that function is called there: `const drain = async () => { await Promise.all(ps) }` with `await drain()` is no E1456",
    () => {
      expectNone(proj(inFn(`${STORE}\nconst drain = async () => { await Promise.all(ps) }\nawait drain()`)));
    },
    CHECK_CASE_BOUND,
  );

  test(
    `a read in a function inside it that is never used does not count: that \`drain\` with \`use(typeof drain)\` is one E1456 at \`ps\`, message \`${STORED}\``,
    () => {
      expectDiags(proj(inFn(`${STORE}\nconst drain = async () => { await Promise.all(ps) }\nuse(typeof drain)`)), [
        want("E1456", "ps: Promise<void>[]", STORED),
      ]);
    },
    CHECK_CASE_BOUND,
  );

  test(
    "for any generated names of the place and its inner reader, the reader called in the declaring function is none and the reader under `typeof` is one E1456 at the place",
    () => {
      const name = fc.stringMatching(/^[a-z]{3,8}$/).filter((n) => !TAKEN.includes(n) && n !== "drain");
      fc.assert(
        fc.property(name, name, fc.boolean(), (place, fn, called) => {
          fc.pre(place !== fn);
          const body = `const ${place}: Promise<void>[] = []\n${place}.push(save())\nconst ${fn} = async () => { await Promise.all(${place}) }\n${called ? `await ${fn}()` : `use(typeof ${fn})`}`;
          if (called) expectNone(proj(inFn(body)), body);
          else expectDiags(proj(inFn(body)), [want("E1456", `${place}: Promise<void>[]`, STORED)], body);
        }),
        { seed: SEED, numRuns: 6 },
      );
    },
    CHECK_CASE_BOUND,
  );
});
