// storedCarriers (k.stored, k.given): places, reads, lost types and what is not held, beyond the clauses' own forms. Seed 1337.
import fc from "fast-check";
import { describe, expect, test } from "vitest";
import { R, SEED, errors, inFn, judged, top } from "./stored-support.ts";

const STORED = "promise stored, never awaited: await it, return it or give it to an owner";
const NOT_READ = "Result's failure not read: return r, or use r.error";
const STORED_LOST = "promise stored where its type is lost: await it, or type the name as a promise";
const RESULT_STORED_LOST = "Result stored where its type is lost: read its error, or type the name as a Result";
const RETURNED_LOST = "promise returned where its type is lost: await it, or type the return as a promise";
const RESULT_RETURNED_LOST = "Result returned where its type is lost: read its error, or type the return as a Result";
const PARAMETER = "promise parameter never awaited: await it or return it, or take only what is read";
const RESULT_PARAMETER = "Result parameter not read: read its error or return it, or take only what is read";
const DISCARDED = "Result discarded: narrow on r.ok and handle r.error";
const TIMER = "async function given to a timer: await ctx.clock.after(ms, signal) in a task, or out.task";

/** The diagnostics of `source` as `code at-text`, the fixture compiling. */
const found = (source: string, path?: string): string[] => {
  expect(errors(source, path), source).toEqual([]);
  return judged(source, path).map((d) => `${d.code} ${d.at.split(/[\s(:;,=]/)[0] ?? ""}`);
};

describe("storedCarriers: places (k.stored Places)", () => {
  test("a `declare`d name is no place", () => {
    expect(found(top("declare const m: Promise<void>[]\nuse(m.length)"))).toEqual([]);
  });

  test("a place this code never stores into is not reported, and one stored into is", () => {
    expect(found(inFn("const ps: Promise<void>[] = []\nuse(ps.length)"))).toEqual([]);
    expect(found(inFn("const s = new Set<Promise<void>>()\nuse(s.size)"))).toEqual([]);
    expect(found(inFn("const cfg = { writes: new Map<string, Promise<void>>() }\nuse(cfg.writes.size)"))).toEqual([]);
    expect(
      found(
        inFn(
          "const cfg = { writes: new Map<string, Promise<void>>() }\ncfg.writes.set('a', save())\nuse(cfg.writes.size)",
        ),
      ),
    ).toEqual(["E1456 cfg"]);
    expect(found(inFn("const ps: Promise<void>[] = []\nps[0] = save()\nuse(ps.length)"))).toEqual(["E1456 ps"]);
  });

  test("a name with no written type that is assigned a carrier is a place", () => {
    expect(found(inFn("let last\nlast = save()\nuse(typeof last)"))).toEqual(["E1456 last"]);
    expect(found(inFn("let last\nlast = save()\nawait last"))).toEqual([]);
  });

  test("a constructor's parameter property is no place: the name bound to the `new` is", () => {
    const holder =
      "class Holder { constructor(readonly p: Promise<void>, private readonly n: number) {} size() { return this.n } }\n";
    expect(found(inFn("const h = new Holder(save(), 1)\nuse(h.size())", holder))).toEqual(["E1456 h"]);
    expect(found(inFn("const h = new Holder(save(), 1)\nawait h.p", holder))).toEqual([]);
  });

  test("the failed half of a `Result` a `find` gives is a place", () => {
    const body = "const rs = [rr(), rr()]\nconst bad = rs.find((r) => !r.ok)\nuse(bad === undefined)";
    const ds = judged(inFn(body));
    expect(ds.map((d) => `${d.code} ${d.at.slice(0, 3)}`)).toEqual(["E1453 bad"]);
    expect(ds[0]?.message).toBe(NOT_READ);
    expect(
      found(inFn("const rs = [rr(), rr()]\nconst bad = rs.find((r) => !r.ok)\nif (bad !== undefined) use(bad.error)")),
    ).toEqual([]);
  });

  test("a destructured parameter binds a place for a carrier property, and one it does not bind is reported at the pattern", () => {
    expect(found(top("export function f({ p }: { p: Promise<void>; n: number }) { return typeof p }"))).toEqual([
      "E1456 p",
    ]);
    expect(found(top("export async function f({ p }: { p: Promise<void>; n: number }) { await p }"))).toEqual([]);
    expect(found(top("export function f({ n }: { p: Promise<void>; n: number }) { return n }"))).toEqual(["E1456 {"]);
  });
});

describe("storedCarriers: reads (k.stored Reads, Used functions)", () => {
  test("a read counts in the function that declares its place, used or not", () => {
    expect(found(top("async function dead() {\n  const p = save()\n  await p\n}"))).toEqual([]);
    expect(found(top("function dead(p: Promise<void>) { return p }"))).toEqual([]);
    expect(
      found(top("function dead(p: Promise<void>) { const later = async () => { await p }\n use(later) }")),
    ).toEqual(["E1456 p"]);
  });

  test("a promise of `unknown` given to `Promise.all` through an iterable is read", () => {
    const body = "const running = new Set<Promise<unknown>>()\nrunning.add(save())\nawait Promise.all(running)";
    expect(found(inFn(body))).toEqual([]);
  });

  test("a rejection handler on a stored promise takes it: E1452 judges the catch, and the place is read", () => {
    const ds = judged(inFn("const p = save()\nawait p.catch(() => undefined)"));
    expect(ds).toEqual([]);
  });

  test("a callback given to a method of a value no name holds reads it where it reads the element's `error`", () => {
    expect(found(inFn("(await Promise.all([prr()])).forEach((r) => {\n  if (!r.ok) use(r.error)\n})"))).toEqual([]);
    const ds = judged(inFn("use((await Promise.all([prr()])).every((r) => r.ok))"));
    expect(ds.map((d) => d.message)).toEqual([DISCARDED]);
  });

  test("a promise of a `Result` whose `then` callback ignores it is discarded, and one that reads its code is not", () => {
    expect(judged(inFn("const late = prr().then(() => 'late')\nawait late")).map((d) => d.message)).toEqual([
      DISCARDED,
    ]);
    expect(found(inFn("const late = prr().then((r) => (r.ok ? 'late' : r.error.code))\nawait late"))).toEqual([]);
  });

  test("an element of a part of an object made here still holds the carrier", () => {
    const head = "declare function box<T>(v: T): { inner: { value: T } }\n";
    expect(found(inFn("const x = box(save())\nconst part = x.inner\nuse(part)", head))).toEqual(["E1456 part"]);
    expect(found(inFn("const x = box(save())\nconst part = x.inner\nawait part.value", head))).toEqual([]);
  });
});

describe("storedCarriers: a lost type (k.given Lost)", () => {
  test("a carrier that initializes a name whose written type keeps none is refused at the value, and a later `await` reads nothing", () => {
    const ds = judged(inFn("let p: unknown = save()\nawait p"));
    expect(ds.map((d) => [d.code, d.at.slice(0, 4), d.message])).toEqual([["E1456", "save", STORED_LOST]]);
    const rs = judged(inFn("const r: unknown = rr()\nuse(r)"));
    expect(rs.map((d) => [d.code, d.at.slice(0, 2), d.message])).toEqual([["E1453", "rr", RESULT_STORED_LOST]]);
  });

  test("a carrier assigned to a name or a property whose written type keeps none is refused at the value", () => {
    expect(judged(inFn("let p: unknown\np = save()\nuse(p)")).map((d) => d.message)).toEqual([STORED_LOST]);
    const head = "declare const o: { last: unknown }\n";
    expect(judged(inFn("o.last = save()", head)).map((d) => d.message)).toEqual([STORED_LOST]);
  });

  test("a carrier returned under a written return type that keeps none has the return's message", () => {
    expect(judged(top("export function f(): unknown { return save() }")).map((d) => d.message)).toEqual([
      RETURNED_LOST,
    ]);
    expect(judged(top("export function f(): unknown { return rr() }")).map((d) => d.message)).toEqual([
      RESULT_RETURNED_LOST,
    ]);
    expect(found(top("export function f(): Promise<void> { return save() }"))).toEqual([]);
  });

  test("a promise of a `Result` stored in a name typed `Promise<unknown>` loses its `Result`", () => {
    const ds = judged(inFn("const p: Promise<unknown> = prr()\nawait p"));
    expect(ds.map((d) => [d.code, d.message])).toEqual([["E1453", RESULT_STORED_LOST]]);
  });

  test("`const p = save()` with `void p` is one E1456, at `p`", () => {
    const ds = judged(inFn("const p = save()\nvoid p"));
    expect(ds.map((d) => [d.code, d.at.slice(0, 1), d.message])).toEqual([["E1456", "p", STORED]]);
  });
});

describe("storedCarriers: parameters (k.given Parameters)", () => {
  test("a parameter of an object type from this project is a place for each carrier property, at any depth", () => {
    const type = `{ id: string; inner: { r: ${R} } }`;
    const unread = judged(top(`export const idOf = (job: ${type}) => job.id`));
    expect(unread.map((d) => [d.code, d.at.slice(0, 3), d.message])).toEqual([["E1453", "job", RESULT_PARAMETER]]);
    expect(
      found(top(`export const codeOf = (job: ${type}) => (job.inner.r.ok ? null : job.inner.r.error.code)`)),
    ).toEqual([]);
    expect(found(top(`export const partOf = (job: ${type}) => job.inner`))).toEqual([]);
  });

  test("a parameter read through `Pick` of the fields a function reads is no place", () => {
    const head = "type Chan = { tail: Promise<void>; v: number }\n";
    expect(judged(top("export function wake(c: Chan): void { c.v++ }", head)).map((d) => d.message)).toEqual([
      PARAMETER,
    ]);
    expect(found(top("export function wake(c: Pick<Chan, 'v'>): void { c.v++ }", head))).toEqual([]);
  });

  test("a parameter typed with a type of a kernel package is no place for that type's properties", () => {
    const head = "import type { Ctx } from '@keel/ctx'\n";
    expect(found(top("export function modeOf(ctx: Ctx) { return typeof ctx }", head))).toEqual([]);
  });
});

describe("storedCarriers: timers (k.floating 3)", () => {
  test("an `async` function given to `setTimeout` or `setInterval` has the timer's message", () => {
    for (const timer of ["setTimeout", "setInterval"]) {
      const ds = judged(top(`${timer}(async () => { await save() }, 10)`));
      expect(
        ds.map((d) => [d.code, d.message]),
        timer,
      ).toEqual([["E1456", TIMER]]);
    }
    expect(found(top("setTimeout(() => { use(1) }, 10)"))).toEqual([]);
  });
});

describe("storedCarriers: laws", () => {
  const NON_READS = [
    "use(P.length)",
    "use(typeof P)",
    "use(!P)",
    "if (P) use(1)",
    "use(`${P.length}`)",
    "use(P)",
    "void P",
    "P.length",
  ];
  const READS = [
    "await Promise.all(P)",
    "for (const one of P) await one",
    "return P",
    "await keep(P)",
    "const moved = P\nawait Promise.all(moved)",
    "await Promise.all(P.map((one) => one))",
  ];
  const KEEP = "declare const keep: (xs: readonly Promise<void>[]) => Promise<void>\n";
  const name = fc
    .stringMatching(/^[a-z]{3,7}$/)
    .filter(
      (n) =>
        !["save", "use", "keep", "one", "moved", "rr", "prr", "void", "for", "new", "let", "var", "try"].includes(n),
    );

  test("for any generated name and any generated set of uses that read nothing, a parameter that holds promises is one E1456 at its name; with one read added in any position, none", () => {
    fc.assert(
      fc.property(name, fc.subarray(NON_READS, { minLength: 1 }), fc.constantFrom(...READS), (p, blind, read) => {
        const on = (text: string): string => text.split(/\bP\b/).join(p);
        const refused = `export async function f(${p}: Promise<void>[]) {\n  ${blind.map(on).join("\n  ")}\n}`;
        const ds = judged(top(refused, KEEP));
        expect(
          ds.map((d) => [d.code, d.at.slice(0, p.length), d.message]),
          refused,
        ).toEqual([["E1456", p, PARAMETER]]);
        const accepted = `export async function f(${p}: Promise<void>[]) {\n  ${blind.map(on).join("\n  ")}\n  ${on(read).split("\n").join("\n  ")}\n}`;
        expect(judged(top(accepted, KEEP)), accepted).toEqual([]);
      }),
      { seed: SEED, numRuns: 12 },
    );
  });

  test("for any generated number of `then` calls on a stored promise, the chain as a statement reads nothing and the chain awaited reads it", () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 4 }), (n) => {
        const chain = `p${".then(() => undefined)".repeat(n)}`;
        const dropped = judged(inFn(`const p = save()\n${chain}`));
        expect(
          dropped.map((d) => [d.code, d.at.slice(0, 1)]),
          chain,
        ).toEqual([["E1456", "p"]]);
        expect(judged(inFn(`const p = save()\nawait ${chain}`)), chain).toEqual([]);
      }),
      { seed: SEED, numRuns: 5 },
    );
  });

  test("no diagnostic of a stored or lost carrier offers a fix", () => {
    fc.assert(
      fc.property(
        fc.constantFrom(
          "const ps: Promise<void>[] = []\nps.push(save())\nuse(ps.length)",
          "use(save())",
          "const r = rr()\nuse(r)",
          "let p: unknown = save()",
          "use([save()].length)",
        ),
        (body) => {
          const ds = judged(inFn(body));
          expect(ds.length, body).toBeGreaterThan(0);
          for (const d of ds) expect(d.fix, body).toBeUndefined();
        },
      ),
      { seed: SEED, numRuns: 5 },
    );
  });
});
