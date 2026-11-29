// k.given and k.stored beyond the clauses' own forms: dropped collections, functions that declare no parameter, defaults,
// objects in collections, fields stored from outside, readers given by name.
import { describe, expect, test } from "vitest";
import { R, errors, inFn, judged, top } from "./stored-support.ts";

const DISCARDED = "Result discarded: narrow on r.ok and handle r.error";
const NOT_READ = "Result's failure not read: return r, or use r.error";
const UNDECLARED = "function takes a Result and declares no parameter: declare it, then read its error";
const UNDECLARED_PROMISE = "function takes a promise and declares no parameter: declare it, then await or return it";
const RESULT_PARAMETER = "Result parameter not read: read its error or return it, or take only what is read";
const RESULT_STORED_LOST = "Result stored where its type is lost: read its error, or type the name as a Result";
const STORED_LOST = "promise stored where its type is lost: await it, or type the name as a promise";
const TIMER = "async function given to a timer: await ctx.clock.after(ms, signal) in a task, or out.task";
const T = `type R = ${R}\n`;

/** The diagnostics of `source` as `code at-text`, the fixture compiling. */
const found = (source: string): string[] => {
  expect(errors(source), source).toEqual([]);
  return judged(source).map((d) => `${d.code} ${d.at.split(/[\s(:;,=]/)[0] ?? ""}`);
};
const messages = (source: string): string[] => judged(source).map((d) => d.message);

describe("a value in a statement that still keeps a `Result` (k.given Lost)", () => {
  const head = `declare const items: number[]\ndeclare const saveItem: (n: number) => Promise<${R}>\n`;
  test("a collection of them given to a combinator and dropped is E1453 at the statement", () => {
    const source = inFn("await Promise.all(items.map((i) => saveItem(i)))", head);
    expect(found(source)).toEqual(["E1453 await"]);
    expect(messages(source)).toEqual([DISCARDED]);
    expect(found(inFn("await Promise.all([save(), prr()])"))).toEqual(["E1453 await"]);
    expect(found(inFn("[rr()]"))).toEqual(["E1453 [rr"]);
    expect(found(inFn("rr(), use(1)"))).toEqual(["E1453 rr"]);
  });

  test("the same collections read are none", () => {
    expect(
      found(
        inFn(
          "const rs = await Promise.all(items.map((i) => saveItem(i)))\nfor (const r of rs) if (!r.ok) return r",
          head,
        ),
      ),
    ).toEqual([]);
    expect(found(inFn("return await Promise.all([save(), prr()])"))).toEqual([]);
    expect(found(inFn("await Promise.all([save(), save()])"))).toEqual([]);
  });

  test("a call as a statement whose result is an object with a `Result` property is E1453", () => {
    const mk = `${T}declare const mk: () => { id: number; r: R }\ndeclare const amk: () => Promise<{ id: number; r: R }>\n`;
    expect(found(inFn("mk()", mk))).toEqual(["E1453 mk"]);
    expect(found(inFn("await amk()", mk))).toEqual(["E1453 await"]);
    expect(messages(inFn("mk()", mk))).toEqual([DISCARDED]);
    expect(found(inFn("const x = mk()\nif (!x.r.ok) use(x.r.error)", mk))).toEqual([]);
  });

  test("an iterator's step dropped is E1453, and the same generator read by `for…of` is none", () => {
    expect(found(top("function* gen() { yield rr() }\ngen().next()"))).toEqual(["E1453 gen"]);
    expect(found(top("function* gen() { yield rr() }\nfor (const r of gen()) if (!r.ok) use(r.error)"))).toEqual([]);
  });

  test("a tuple's pattern that leaves a member holding a `Result` with no name reads nothing", () => {
    expect(found(inFn("const [a] = await Promise.all([prr(), prr()])\nif (!a.ok) return a"))).toEqual(["E1453 await"]);
    expect(
      found(inFn("const [a, b] = await Promise.all([prr(), prr()])\nif (!a.ok) return a\nif (!b.ok) return b")),
    ).toEqual([]);
    expect(found(inFn("const [a] = await Promise.all([prr(), save()])\nif (!a.ok) return a"))).toEqual([]);
  });
});

describe("a function that takes a carrier and declares no use of it (k.given Parameters)", () => {
  test("a function literal that meets a function type with a `Result` parameter and declares none is E1453 at the literal", () => {
    const source = inFn("const sink: (r: R) => void = () => {}\nsink(rr())", T);
    expect(found(source)).toEqual(["E1453 "]);
    expect(messages(source)).toEqual([UNDECLARED]);
    expect(judged(source)[0]?.at.startsWith("() => {}")).toBe(true);
    const each = `${T}declare const each: (f: (r: R) => void) => void\n`;
    expect(messages(inFn("each(() => {})", each))).toEqual([UNDECLARED]);
    expect(messages(inFn("each(function () { use(1) })", each))).toEqual([UNDECLARED]);
    const later = "declare const later: (f: (p: Promise<void>) => void) => void\n";
    expect(messages(inFn("later(() => {})", later))).toEqual([UNDECLARED_PROMISE]);
  });

  test("a method that implements one is judged the same, in an object literal and in a class", () => {
    const taker = `${T}interface Taker { take(r: R): void }\n`;
    expect(messages(top("const t: Taker = { take() {} }\nt.take(rr())", taker))).toEqual([UNDECLARED]);
    expect(messages(top("export class A implements Taker { take() {} }", taker))).toEqual([UNDECLARED]);
    expect(found(top("export class B implements Taker { take(r: R) { if (!r.ok) use(r.error) } }", taker))).toEqual([]);
  });

  test("a parameter typed by the function type it meets is a place", () => {
    const each = `${T}declare const each: (f: (r: R) => void) => void\n`;
    const unread = inFn("each((r) => {})", each);
    expect(found(unread)).toEqual(["E1453 r)"]);
    expect(messages(unread)).toEqual([RESULT_PARAMETER]);
    expect(found(inFn("each((r) => { if (!r.ok) use(r.error) })", each))).toEqual([]);
  });

  test("a function given to a default library's method is Reads 7's, and one with a rest parameter declares them all", () => {
    expect(found(inFn("const rs = [rr()]\nuse(rs.map(() => 1))\nfor (const r of rs) if (!r.ok) return r"))).toEqual([]);
    expect(found(inFn("await prr().then((r) => (r.ok ? 1 : r.error.code))"))).toEqual([]);
    const each = `${T}declare const each: (f: (r: R) => void) => void\n`;
    expect(found(inFn("each((...all) => { for (const r of all) if (!r.ok) use(r.error) })", each))).toEqual([]);
  });

  test("a default value is a stored value: the parameter is its place, and a written type that keeps none loses it", () => {
    const unread = top("export function g(r = rr()) {}");
    expect(found(unread)).toEqual(["E1453 r"]);
    expect(messages(unread)).toEqual([RESULT_PARAMETER]);
    expect(found(top("export function g(r = rr()) { return r }"))).toEqual([]);
    const lost = top("export function g(p: unknown = rr()) { use(p) }");
    expect(found(lost)).toEqual(["E1453 rr"]);
    expect(messages(lost)).toEqual([RESULT_STORED_LOST]);
    expect(found(top("export function g(p = save()) { use(typeof p) }"))).toEqual(["E1456 p"]);
  });

  test("a function declared with no body is not held", () => {
    expect(found(inFn("sink(rr())", `${T}declare function sink(r: R): void\n`))).toEqual([]);
    expect(found(top("declare const t: Taker\nt.take(rr())", `${T}interface Taker { take(r: R): void }\n`))).toEqual(
      [],
    );
  });
});

describe("a `Result` in a property of an object in a collection (k.given Containers)", () => {
  test("a name bound to such a collection is a place", () => {
    expect(found(inFn("const out = [1, 2].map((n) => ({ n, r: rr() }))\nuse(out.length)"))).toEqual(["E1453 out"]);
    expect(messages(inFn("const out = [1, 2].map((n) => ({ n, r: rr() }))\nuse(out.length)"))).toEqual([NOT_READ]);
    expect(
      found(inFn("const xs: { id: number; r: R }[] = []\nxs.push({ id: 1, r: rr() })\nuse(xs.length)", T)),
    ).toEqual(["E1453 xs"]);
    expect(found(inFn("const m = new Map<string, { r: R }>()\nm.set('a', { r: rr() })\nuse(m.size)", T))).toEqual([
      "E1453 m",
    ]);
    expect(found(inFn("const xs: { id: number; r: R }[] = []\nuse(xs.length)", T))).toEqual([]);
  });

  test("an element taken from it holds the `Result`, read through the property", () => {
    const made = "const out = [1, 2].map((n) => ({ n, r: rr() }))\n";
    expect(found(inFn(`${made}for (const o of out) if (!o.r.ok) return o.r`))).toEqual([]);
    expect(found(inFn(`${made}return out.map((o) => (o.r.ok ? null : o.r.error))`))).toEqual([]);
    expect(
      found(inFn(`${made}const bad = out.find((o) => !o.r.ok)\nif (bad !== undefined && !bad.r.ok) use(bad.r.error)`)),
    ).toEqual([]);
    expect(found(inFn(`${made}return out`))).toEqual([]);
    expect(found(inFn(`${made}use(out.map((o) => o.n))`))).toEqual(["E1453 out"]);
    expect(found(inFn(`${made}for (const o of out) use(o.n)`))).toEqual(["E1453 o"]);
  });

  test("a property named `error` of the holding object is no read of the `Result`", () => {
    expect(found(inFn("const o = { error: 1, r: rr() }\nuse(o.error)"))).toEqual(["E1453 o"]);
  });

  test("an object literal under a written type that keeps a collection is a place once stored into", () => {
    const cfg = "const cfg: { writes: Map<string, R> } = { writes: new Map() }\n";
    expect(found(inFn(`${cfg}cfg.writes.set('a', rr())\nuse(cfg.writes.size)`, T))).toEqual(["E1453 cfg"]);
    expect(found(inFn(`${cfg}use(cfg.writes.size)`, T))).toEqual([]);
    expect(
      found(inFn(`${cfg}cfg.writes.set('a', rr())\nfor (const r of cfg.writes.values()) if (!r.ok) return r`, T)),
    ).toEqual([]);
    const promises = "const cfg: { writes: Map<string, Promise<void>> } = { writes: new Map() }\n";
    expect(found(inFn(`${promises}cfg.writes.set('a', save())\nuse(cfg.writes.size)`))).toEqual(["E1456 cfg"]);
  });

  test("a promise in such a property is not held", () => {
    expect(found(inFn("const jobs = [1, 2].map((n) => ({ n, done: save() }))\nuse(jobs.length)"))).toEqual([]);
  });

  test("the rest of a pattern that holds the property is a place", () => {
    const f = (body: string): string => top(`export function f(o: { n: number; r: R }) { ${body} }`, T);
    expect(found(f("const { n, ...others } = o; use(n); use(others)"))).toEqual(["E1453 others"]);
    expect(found(f("const { n, ...others } = o; use(n); if (!others.r.ok) use(others.r.error)"))).toEqual([]);
  });
});

describe("a field stored into through an instance (k.stored Places)", () => {
  test("a field of a class that is not exported, stored from outside the class, is a place", () => {
    const cls = `${T}class S { last?: R; n = 0 }\n`;
    expect(found(top("const s = new S()\ns.last = rr()\nuse(s.n)", cls))).toEqual(["E1453 last?"]);
    expect(
      found(top("const s = new S()\ns.last = rr()\nif (s.last !== undefined && !s.last.ok) use(s.last.error)", cls)),
    ).toEqual([]);
    const items = `${T}class S { items: R[] = [] }\n`;
    expect(found(top("const s = new S()\ns.items.push(rr())\nuse(s.items.length)", items))).toEqual(["E1453 items"]);
    expect(found(top("class P { last?: Promise<void> }\nconst s = new P()\ns.last = save()\nuse(s)"))).toEqual([
      "E1456 last?",
    ]);
  });

  test("a field read by a destructuring of its instance moves to the name bound", () => {
    const q = (drain: string): string =>
      top(
        `export class Q { private items: Promise<void>[] = []; add() { this.items.push(save()) }\n  async drain() { ${drain} } }`,
      );
    expect(found(q("const { items } = this; await Promise.all(items)"))).toEqual([]);
    expect(found(q("const { items } = this; use(items.length)"))).toEqual(["E1456 items"]);
  });
});

describe("a reader given by name (k.stored Reads 7)", () => {
  const fns = `${T}const codeOf = (r: R) => (r.ok ? null : r.error.code)\nfunction report(r: R) { if (!r.ok) use(r.error) }\nconst pass = (r: R) => r\nconst okOf = (r: R) => r.ok\n`;
  test("a name bound to a function in the file is judged as a literal is", () => {
    expect(found(inFn("const rs = [rr(), rr()]\nuse(rs.map(codeOf))", fns)).filter((d) => d.endsWith("rs"))).toEqual(
      [],
    );
    expect(found(inFn("const rs = [rr(), rr()]\nrs.forEach(report)", fns)).filter((d) => d.endsWith("rs"))).toEqual([]);
  });

  test("a parameter the named function only returns counts through the call's own result", () => {
    expect(
      found(inFn("const rs = [rr(), rr()]\nuse(rs.map(pass).length)", fns)).filter((d) => d.endsWith("rs")),
    ).toEqual(["E1453 rs"]);
    expect(found(inFn("const rs = [rr(), rr()]\nreturn rs.map(pass)", fns)).filter((d) => d.endsWith("rs"))).toEqual(
      [],
    );
  });

  test("a named function that reads only `ok` reads nothing", () => {
    expect(found(inFn("const rs = [rr(), rr()]\nuse(rs.every(okOf))", fns)).filter((d) => d.endsWith("rs"))).toEqual([
      "E1453 rs",
    ]);
  });
});

describe("smaller forms", () => {
  test("a value assigned to a property whose written type keeps none is refused at the value", () => {
    const source = inFn("const o: { x: unknown } = { x: 1 }\no.x = save()\nuse(o)");
    expect(found(source)).toEqual(["E1456 save"]);
    expect(messages(source)).toEqual([STORED_LOST]);
  });

  test("an assignment to a place is its value where it stands", () => {
    expect(found(top("let cached: Promise<void> | undefined\nexport const get = () => (cached ??= save())"))).toEqual(
      [],
    );
    expect(
      found(
        top("let cached: Promise<void> | undefined\nexport const get = () => {\n  cached ??= save()\n  return 1\n}"),
      ),
    ).toEqual(["E1456 cached"]);
  });

  test("a bound `async` function given to a timer is refused as the function is", () => {
    const source = top("async function tick() { await save() }\nsetTimeout(tick.bind(null))");
    expect(found(source)).toEqual(["E1456 tick.bind"]);
    expect(messages(source)).toEqual([TIMER]);
  });

  test("a `Result` in the `initial` given to `store()` is store state, not held", () => {
    const source =
      "import { ok, s } from '@keel/schema'\nimport { store } from '@keel/store'\nconst State = s.object({ last: s.result(s.number(), s.error('m.locked', s.object({}))) })\nexport const lock = store(State, { last: ok(0) })\n";
    expect(judged(source, "modules/m/lock.ts")).toEqual([]);
  });

  test("a parameter a function hands only to itself, and a getter's carrier, are not held", () => {
    expect(found(top("export function drop(r: R, n = 0): void { if (n > 0) drop(r, n - 1) }", T))).toEqual([]);
    expect(found(top("class G { get r() { return rr() } }\nexport const g = new G()\nuse(g.r)"))).toEqual([]);
  });
});
