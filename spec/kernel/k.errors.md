# k.errors: Results and error rules
status: implemented

**Split.** Expected failures (invalid input, not found, denied, conflict, network) are values: a `KeelError` in a `Result` (k.attempt). Unexpected failures (bugs, broken invariants, a library's throw nothing claimed) are thrown and reach the nearest `<Boundary>` or the server's owner of the request. Code held to the rules raises one only with `defect` (k.defects), and never for a failure a `Result` type names. A failure a caller could handle (retry, another path, telling a person) is a value, also when it arrives as a platform's throw, which `expect` then names.

**API.**
```ts
import { s, ok, err, attempt, defect, type Result } from '@keel/schema'
export const OrderLocked = s.error('orders.locked', s.object({ id: s.id('Order') })) // in *.schema.ts
function close(o: Order): Result<Order, s.infer<typeof OrderLocked>> {
  return o.locked ? err(OrderLocked.make({ id: o.id })) : ok({ ...o, open: false })
}
const r = close(order)
if (r.ok) use(r.value); else show(r.error.code)
const prefs = Prefs.parseJson(text)
const saved = await attempt(() => pg.query(text), (x) => (isUnique(x) ? Taken.make({}) : undefined))
```
- `Result<T, E>`'s only constructors are `ok` and `err`; no `map` or `unwrap`: narrow on `r.ok`. `s.result(T, E)` is its schema (codec for loaders, actions, services).
- `KeelError<C, D>` is a serializable `{ code: C, message: string, data: D, cause? }` (k.attempt). `code` is a dotted string literal; app codes start with the module id (E1155). `s.error(code, data)` declares one; `.make(data, message?)` builds one (message defaults to the code).
- Kernel codes: `keel.unexpected`, `keel.notFound`, `keel.denied`, `keel.fields` (k.forms), `keel.payloadTooLarge`, `keel.conflict`, `keel.unreachable` and `keel.busy` (k.server), `schema.invalid` (`SchemaError`, data `{ issues: { path, rule }[] }`), `api.*` (k.services). KeelError codes are data, E-codes diagnostics; they never share a namespace.
- `attempt(fn, expect)` is the one catch: `expect` names the thrown values that are expected failures, and every other throw, a defect among them, goes on unchanged (k.attempt). `supervise` is for code that runs other code (k.supervise).
- `try`/`finally` without `catch` is no E1452: the `finally` runs and the throw goes on unchanged. It is how code cleans up after a throw it does not handle, with a flag where the cleanup is for a failure only: `let done = false; try { work(); done = true } finally { if (!done) undo() }`. Control leaving the `finally`, and a `defect` call in it, are E1452.

**Boundaries.** `Boundary`, its fallback and the handlers whose failures it takes: k.fallbacks.

**Failures.** A failure is either handled by code that reads it or reaches an owner that reports it: the carriers of that guarantee (a promise, a `Result`, an `error` event) and the rule that code taking a failure reads it are k.failures; the floating-promise forms of E1456 are k.floating.

**Rules.** In app code and a library's files, `unsafe(` ranges included (k.check App code), each callee found as k.unsafe One path says; fixes: k.fixes.
- E1451 `throw`, a call of `Promise.reject` or of a generator's `throw`, or a `new Promise` executor that declares a second parameter or is no function literal, message `throw in app code: return err(E.make(data)) if a caller handles it, else defect('text')`. A `throw` of a `catch` clause's own binding, in that clause and outside a function nested in it, is part of that catch: E1452 reports it and E1451 does not.
- E1452 a catch in any form. `try`/`catch`: `catch in app code: cleanup is try/finally, an expected failure is attempt(fn, expect)`. `.catch()`, a `.then()` given a second argument (`.then(f, g)`), `Promise.allSettled` and `Promise.any`: `<form> in app code: await it; an expected failure is attempt(fn, expect)`. A `return`, `break` or `continue` whose target lies outside the `finally` block holding it, at the statement: `control leaves finally and drops its throw`. A `defect` call in a `finally` block: `defect in finally drops the throw in flight`. The last two also in this repository's every package's `src/` and `unsafe/` (`tooling/structure-lint.mjs`, S0020). A listener for uncaught throws and a promise member check cannot name: k.unsafe One path. `attempt` with one argument: k.attempt; its `expect`: k.expect.
- E1453 a `Result` or `Promise<Result>` discarded as an expression statement, bare or under `void`, inside a function given to `attempt` too, or bound to a name nothing reads, message `Result discarded: narrow on r.ok and handle r.error`; returned where it is dropped, `Result returned where it is dropped`; its failure not read, `Result's failure not read: return r, or use r.error` (k.failures); stored where nothing reads its failure, or given where its type is lost (k.stored, k.given).

- E1454 two `s.error` declarations with the same code.
- E1455 a `defect` call whose message, code or detail is not the literal k.defects asks for.
- E1456 a floating promise (k.floating), or an `onError` or `error` observer that does not read (k.failures).
- E1457, E1458, E1459: k.attempt · E1460: k.expect · E1461: k.supervise.

**Layers.** What holds of a failure, in three layers.
- Check refuses: every throw but `defect`; every catch but `attempt(fn, expect)`, and each way a `finally` drops a throw (E1452); a discarded or unread `Result` (E1453); a floating promise, and an `onError` or `error` observer that does not read (E1456); a defect whose message could carry a value (E1455); a bare throwing built-in (E1457); a failure value that is no made `KeelError` (E1458); a `Result` in a `Result` (E1459); thrown or built text in an error (E1460); `supervise` in app code (E1461); a visible write to module state in server code (E1256, k.shared); a type predicate its body does not prove (E1762, k.identity); a reactive maker after an `await` (E1203, E1208, k.reactive). A fix is offered only where k.fixes says it is right.
- The run time holds, whatever check saw: every throw reaches an owner that reports it once, by code, site and fingerprint and never by its text (k.serverlog Thrown values); a response holds `keel.unexpected` with empty data; `attempt` passes a defect on; `supervise` reports every throw and survives it (k.supervise); `err` refuses what is no `KeelError`, `ok` a `Result`; a write to module state while a request is served is the defect E1256 (k.shared); a value no maker made is refused where it is bound (E1515, k.identity); a maker with no owner is the defect E1203 or E1208; every rejection no code handled is reported on each platform (k.failures Run time).
- Not held: an `expect` whose test nearly every value passes (R1017 lists them); a library hiding its own bug in `supervise` (R1018 lists each call); a defect raised for a failure a caller could have handled (R1013 lists each); a personal value put in `data` whose schema carries no mark; a throw of a function called in a `finally`, which replaces the throw in flight; a throwing call check has no row for, which is a defect at run time; a `Result` stored in an object other code made (k.failures Not held); plain module state a request writes, which nothing refuses (k.shared); code that patches a built-in before the kernel loads (k.identity).

**Conformance.**
- `ok(v)` is `{ ok: true, value: v }`; `err(e)` is `{ ok: false, error: e }`.
- `s.result(T, E)` round-trips every generated ok and err value through its JSON codec.
- `attempt(fn, expect)` returns `ok(value)` when `fn` returns a value, and with `expect` returning `undefined` for every value it throws or rejects with what `fn` threw.
- A throwing transaction leaves `snapshot()` and `log()` equal to their values before the call.
- Each code of Rules has a fixture that triggers it and a clean counterpart.
- In `modules/m/a.ts`, `try { f() } finally { g() }` is no E1452 and `try { f() } catch { g() } finally { h() }` is one, message `catch in app code: cleanup is try/finally, an expected failure is attempt(fn, expect)`.
- In `modules/m/a.ts`, `function f() { try { return defect('bug') } finally { return 7 } }`, `for (;;) { try { g() } finally { break } }` and `for (const x of xs) { try { g(x) } finally { continue } }` are one E1452 each, message `control leaves finally and drops its throw`, at the `return`, `break` or `continue`; `try { g() } finally { for (;;) { break } }` and `try { g() } finally { h() }` are none.
- In `modules/m/a.ts`, `throw new Error('x')` is one E1451, message `throw in app code: return err(E.make(data)) if a caller handles it, else defect('text')`, `new Promise((res, rej) => rej(x))` and `new Promise((_res, rej) => { on(rej) })` are one each at the second parameter, and `new Promise(start)` with `start` a name is one at `start`; `defect('x')` (imported from `@keel/schema`), `new Promise((res) => res(1))` and `new Promise<Result<number, E>>((res) => res(err(T)))` are none.
- In `modules/m/a.ts` with `rr` typed `() => Result<number, E>`: `rr()`, `void rr()`, `void (await prr())` with `prr` its `async` twin, and the statement `rr()` inside `attempt(() => { rr(); return 1 }, expect)` are one E1453 each, message `Result discarded: narrow on r.ok and handle r.error`, with no fix; `return rr()` and `const r = rr(); if (!r.ok) return r` are none.
- `p.catch(g)`, `p.then(f, g)`, `Promise.allSettled(ps)` and `Promise.any(ps)` in `modules/m/a.ts` are one E1452 each whose message starts with the form (`.catch()`, `.then(f, g)`, `Promise.allSettled`, `Promise.any`) and ends ` in app code: await it; an expected failure is attempt(fn, expect)`.
