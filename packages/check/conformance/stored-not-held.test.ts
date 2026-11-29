// Spec: k.stored, clause "`const ps: Promise<void>[] = [save(), save()]` with `await ps[0]` is no E1456."
// Spec: k.given, clause "`function stash(box: { ps: Promise<void>[] }) { box.ps.push(save()) }` and `function id(job: { id: string; runs: Promise<void>[] }) { return job.id }` are no E1456."
// Spec: k.given, clause "`function loop(p: Promise<void>): void { loop(p) }` is no E1456."
// k.stored Not held "an object other code made (a call's result that carries no argument on, a `new` given no carrier) and a `protected` or public field of an exported class: their readers are in files this one cannot see;"
// k.stored Not held "a place read once and stored into again: `await ps[0]` with three promises in `ps`, a `push` after the drain;"
// k.stored Not held "a function that reads a place, is exported or given to a function type, and that nothing calls."
// k.given Not held "a property typed as a collection of carriers (`writes: Map<string, Promise<void>>`) in an object-typed parameter"
// k.given Not held "a carrier given to code check does not read (a kernel package, a plain npm package) whose parameter is typed to keep it: that code holds it;"
// k.given Not held "a parameter a function hands only to itself, or two functions only to each other."
// k.stored Not held "a carrier past Keeps' five levels: a type that grows as it expands has no last level;"
// k.stored Keeps "each reading goes five object types of one declaration deep at most."; k.given Containers "A name whose written type keeps a carrier and whose initializer is an object literal with a property that meets a type keeping one (`const cfg: { writes: Map<string, R> } = { writes: new Map() }`) is a place, as the unwritten form is."
// Reading: the probe for the five levels is Containers' `cfg`, with `writes` replaced by `deep`, an `interface Box<T> { v: T }` nesting of `R[]`, filled with `rr()` by `push` and read only through `length`. Five `Box`es deep the written type keeps the carrier, so `cfg` is a place with no read (one E1453); six deep it keeps none, `cfg` is no place, and the `push` meets `R`, which keeps it: nothing is refused.
// Each case here is a failure check does not see. It is asserted as no E1456 and no E1453 so the edge of the rule is pinned: a change that starts to refuse one of these changes this file.
// k.given Not held "a store's state (k.store) that holds a `Result`, `last: s.result(s.number(), Locked)` written by a transaction's `st.last = r` and read by no selector".
// Seed 1337 (the property below). The type pass is on. Fixtures are source text after the declarations of stored-support.ts.
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { check } from "@keel/check";
import { testTime } from "@keel/tooling/test-time";
import fc from "fast-check";
import { afterAll, describe, expect, test } from "vitest";
import { CHECK_CASE_BOUND } from "./check-time.ts";
import {
  A,
  type Files,
  NOT_READ,
  R,
  SEED,
  expectDiags,
  expectNone,
  file,
  inFn,
  manifest,
  proj,
  top,
  want,
} from "./stored-support.ts";

const LOCKED = file(
  "modules/m/Locked.schema.ts",
  "import { s } from '@keel/schema'\nexport const Locked = s.error('m.locked', s.object({}))\n",
);
const LOCK = `import { ok, s } from '@keel/schema'
import { store, transaction } from '@keel/store'
import { Locked } from './Locked.schema.ts'
const State = s.object({ last: s.result(s.number(), Locked) })
export const lock = store(State, { last: ok(0) })
export const setLast = transaction(lock, 'm.setLast', s.object({ r: s.result(s.number(), Locked) }), (st, { r }) => {
  st.last = r
  return st
})
`;
const BAG = file("modules/m/bag.ts", "export class Bag {\n  ps: Promise<void>[] = []\n}\n");
/** A project on disk whose `node_modules` holds the plain npm package `plainhold`: the type pass reads an installed package from `root`. */
const roots: string[] = [];
const onDisk = (files: Files): string => {
  const root = realpathSync(mkdtempSync(join(tmpdir(), "keel-stored-not-held-")));
  roots.push(root);
  const put = (path: string, text: string): void => {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), text);
  };
  put("package.json", '{"name":"p","private":true,"type":"module"}\n');
  put("node_modules/plainhold/package.json", '{"name":"plainhold","version":"1.0.0","types":"index.d.ts"}\n');
  put("node_modules/plainhold/index.d.ts", "export declare function hold(p: Promise<void>): void\n");
  for (const f of files) put(f.path, f.source);
  return root;
};
/** `cfg` holds `R[]` inside `depth` `Box`es: filled by `push`, read only through `length`. */
const deepCfg = (depth: number): Files => {
  const vs = ".v".repeat(depth);
  const type = `${"Box<".repeat(depth)}${R}[]${">".repeat(depth)}`;
  const value = `${"{ v: ".repeat(depth)}[]${" }".repeat(depth)}`;
  return proj(
    inFn(
      `const cfg: { deep: ${type} } = { deep: ${value} }\ncfg.deep${vs}.push(rr())\nuse(cfg.deep${vs}.length)`,
      "interface Box<T> { v: T }\n",
    ),
  );
};
afterAll(() => {
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true });
});

/** The Not held sentence, the case, its files. */
const CASES: readonly (readonly [string, string, Files])[] = [
  [
    "k.stored Not held, an object other code made",
    "a call's result that carries no argument on: `const o = make()` with `o.p = save()` and `use(o)`, `make` typed `() => { p?: Promise<void> }`",
    proj(inFn("const o = make()\no.p = save()\nuse(o)", "declare const make: () => { p?: Promise<void> }\n")),
  ],
  [
    "k.stored Not held, an object other code made",
    "a `new` given no carrier: `const b = new Bag()` with `b.ps.push(save())` and `use(b.ps.length)`, `Bag` an exported class of another file",
    proj(inFn("const b = new Bag()\nb.ps.push(save())\nuse(b.ps.length)", "import { Bag } from './bag.ts'\n"), A, [
      BAG,
    ]),
  ],
  [
    "k.stored Not held, a `protected` or public field of an exported class",
    "`export class B { protected items: Promise<void>[] = []; add() { this.items.push(save()) } }` with no reader",
    proj(top("export class B { protected items: Promise<void>[] = []; add() { this.items.push(save()) } }")),
  ],
  [
    "k.stored Not held, a `protected` or public field of an exported class",
    "`export class B { items: Promise<void>[] = []; add() { this.items.push(save()) } }` with no reader",
    proj(top("export class B { items: Promise<void>[] = []; add() { this.items.push(save()) } }")),
  ],
  [
    "k.stored Not held, a place read once and stored into again",
    "`const ps: Promise<void>[] = [save(), save()]` with `await ps[0]`",
    proj(inFn("const ps: Promise<void>[] = [save(), save()]\nawait ps[0]")),
  ],
  [
    "k.stored Not held, a place read once and stored into again",
    "`await ps[0]` with three promises in `ps`",
    proj(inFn("const ps: Promise<void>[] = [save(), save(), save()]\nawait ps[0]")),
  ],
  [
    "k.stored Not held, a place read once and stored into again",
    "a `push` after the drain: `ps.push(save())`, `await Promise.all(ps)`, `ps.push(save())`",
    proj(inFn("const ps: Promise<void>[] = []\nps.push(save())\nawait Promise.all(ps)\nps.push(save())")),
  ],
  [
    "k.stored Not held, a function that reads a place, is exported or given to a function type, and that nothing calls",
    "`export const settled = async () => { await Promise.all(ps) }` that no file calls",
    proj(
      top(
        "const ps: Promise<void>[] = []\nel.addEventListener('click', () => { ps.push(save()) })\nexport const settled = async () => { await Promise.all(ps) }",
      ),
    ),
  ],
  [
    "k.stored Not held, a function that reads a place, is exported or given to a function type, and that nothing calls",
    "the reader given to `later(f: () => Promise<void>): void`, a function type, and never called",
    proj(
      top(
        "const ps: Promise<void>[] = []\nel.addEventListener('click', () => { ps.push(save()) })\nlater(async () => { await Promise.all(ps) })",
        "declare const later: (f: () => Promise<void>) => void\n",
      ),
    ),
  ],
  [
    "k.given Not held, a store's state that holds a `Result`",
    "`last: s.result(s.number(), Locked)` written by a transaction's `st.last = r` and read by no selector",
    proj(LOCK, "modules/m/lock.ts", [LOCKED]),
  ],
  [
    "k.given Not held, a property typed as a collection of carriers in an object-typed parameter",
    "`function stash(box: { ps: Promise<void>[] }) { box.ps.push(save()) }`",
    proj(top("function stash(box: { ps: Promise<void>[] }) { box.ps.push(save()) }")),
  ],
  [
    "k.given Not held, a property typed as a collection of carriers in an object-typed parameter",
    "`function id(job: { id: string; runs: Promise<void>[] }) { return job.id }`",
    proj(top("function id(job: { id: string; runs: Promise<void>[] }) { return job.id }")),
  ],
  [
    "k.given Not held, a property typed as a collection of carriers in an object-typed parameter",
    "`writes: Map<string, Promise<void>>` in a config parameter read for another field",
    proj(
      top("export function name(config: { name: string; writes: Map<string, Promise<void>> }) { return config.name }"),
    ),
  ],
  [
    "k.given Not held, a property typed as a collection of carriers in an object-typed parameter",
    "a collection of `Result`s in such a parameter, read for its size",
    proj(top(`export function count(state: { rs: ${R}[] }) { return state.rs.length }`)),
  ],
  [
    "k.given Not held, a parameter a function hands only to itself",
    "`function loop(p: Promise<void>): void { loop(p) }`",
    proj(top("function loop(p: Promise<void>): void { loop(p) }")),
  ],
  [
    "k.given Not held, two functions only to each other",
    "`function ping(p: Promise<void>): void { pong(p) }` beside `function pong(p: Promise<void>): void { ping(p) }`",
    proj(top("function ping(p: Promise<void>): void { pong(p) }\nfunction pong(p: Promise<void>): void { ping(p) }")),
  ],
];

describe("k.stored and k.given Not held: what the rule leaves alone, each with its sentence", () => {
  for (const [clause, name, files] of CASES) {
    test(
      `${clause}: ${name} is no E1456 and no E1453`,
      () => {
        expectNone(files);
      },
      CHECK_CASE_BOUND,
    );
  }

  test(
    "k.given Not held, a carrier given to code check does not read whose parameter is typed to keep it: `hold(save())` with `hold(p: Promise<void>): void` from a plain npm package's `.d.ts` is no E1456, and the fixture compiles",
    () => {
      // The project on disk holds no kernel package, so the fixture imports none and has no module manifest.
      const files: Files = [
        file(
          A,
          "import { hold } from 'plainhold'\ndeclare const save: () => Promise<void>\nexport async function f() {\n  hold(save())\n}\n",
        ),
      ];
      const ds = check(files, { root: onDisk(files) }).diagnostics;
      expect(ds.filter((d) => d.code === "E1751").map((d) => d.message)).toEqual([]);
      expect(ds.filter((d) => d.code === "E1456" || d.code === "E1453")).toEqual([]);
    },
    CHECK_CASE_BOUND,
  );

  test(
    "for any generated number of promises in the array and any generated index, one element awaited is no E1456 (k.stored Not held: which element a read reaches is not followed)",
    () => {
      fc.assert(
        fc.property(fc.integer({ min: 2, max: 5 }), fc.nat({ max: 4 }), (n, i) => {
          const body = `const ps: Promise<void>[] = [${Array.from({ length: n }, () => "save()").join(", ")}]\nawait ps[${i % n}]`;
          expectNone(proj(inFn(body)), body);
        }),
        { seed: SEED, numRuns: 6 },
      );
    },
    CHECK_CASE_BOUND,
  );

  test(
    "k.stored Not held, a carrier past Keeps' five levels: `const cfg: { deep: Box<Box<Box<Box<Box<Box<R[]>>>>>> } = { deep: … }` with `cfg.deep.v.v.v.v.v.v.push(rr())` and `use(cfg.deep.v.v.v.v.v.v.length)`, six `Box`es deep, is no E1456 and no E1453",
    () => {
      expectNone(deepCfg(6));
    },
    // Covers a walk six levels into one declaration's object types: it ends at the bound.
    testTime(120_000),
  );

  test(
    "k.stored Keeps, within the five levels: the same `cfg` five `Box`es deep, filled by `push` and read only through `length`, is one E1453 at `cfg`, k.stored's message",
    () => {
      expectDiags(deepCfg(5), [want("E1453", "cfg: {", NOT_READ)]);
    },
    // Covers a walk five levels into one declaration's object types.
    testTime(120_000),
  );
});
