# k.failures: Failures
status: implemented

**Principle.** A failure is either handled by code that reads it or reaches an owner that reports it; no form discards one. It holds in three layers, each checkable: what `keel check` refuses (Sinks, Taking a failure), what the run time reports whatever check missed (Run time), and what neither holds (Not held).

**Sinks.** A carrier is a value that may hold a failure: a promise (its rejection), a `Result` or a promise of one (its `err`; the failed half alone too, a `Result` narrowed by `!r.ok` or `find`'s `Err | undefined`), an `error` event. Through its type pass, check follows each carrier app code makes to one of four sinks:
1. taken: a promise awaited (`await`, `for await`); a `Result` whose failure is read (Taking a failure);
2. returned, to a caller the same rule then judges;
3. given to an owner that reports: a `task` (k.task), a `Handler` (k.fallbacks Handlers), a `resource`, or a loader, action, guard or runner the kernel awaits;
4. given to other code, where the type it meets keeps it (k.given). That code holds it. Where check reads that code, a direct parameter and a carrier property of an object-typed parameter are places it must read (k.given Parameters); what check does not judge there is under Not held, and a promise let go still rejects into Run time. No list of allowed callees exists: the parameter's type decides, and a library types its parameter as a promise to be handed one.
A carrier stored in a name, a collection or a property has reached no sink: k.stored asks that its outcome reach one. A carrier that reaches no sink is discarded. A promise is E1456, in the forms k.floating lists. A `Result` is E1453: one that is a statement's value or an unread binding's initializer (`Result discarded: narrow on r.ok and handle r.error`); one a function returns where the type it meets drops the return value, as k.floating 3 reads that type, a `Handler` aside (at the function, `Result returned where it is dropped`); one stored where nothing reads its failure (k.stored), given where its type is lost or to a parameter nothing reads (k.given);
 and one whose failure nothing reads.

**Reading.** A failure is a `Result`'s `error`, the parameter of a scope's `onError`, or the event an observer naming `'error'` receives. Code reads it when the failure, a property reached from it or a name destructured from it is given as a call's argument or called, returned, thrown, written to a binding, property or element that is itself read, or, for a `KeelError`'s `code`, compared with a string literal or switched on, so that which failure it is decides what runs. A failure that is absent, `_`-named, tested only for truth, or used only in a discarded expression or under `void` is not read.

**Taking a failure.** Code that takes a failure out of its carrier stands in for an owner, so it reads the failure or is refused, in every file E1456 reads (k.floating Scope):
- a `Result`, `attempt`'s among them: its failure is read where `r.error` is read or `r` itself reaches sink 2, 3 or 4; reading only `r.ok` or `r.value` is E1453 at the declaration's name or pattern, or at the expression where none is bound, `Result's failure not read: return r, or use r.error`;
- a scope's `onError` written as a function that does not read its parameter: E1456 at the function, `onError does not read the error`;
- an observer naming `'error'` (k.ctx Observers) written as a function that does not read its parameter: E1456 at the function, `error observer does not read the event`; one given `'*'` takes no error and is not judged;
- an `onError` or observer given by name is judged by its declaration in a file E1456 reads, else counted as reading.
A `catch` clause, a rejection handler (`.catch(g)`, `.then(f, g)`), `Promise.allSettled` and `Promise.any` take a rejection where no reading rule reaches, so each is refused whole: E1452 (k.errors), `unsafe` ranges included. `attempt` is the one catch, and what it gives is a `Result`. A `Boundary` reports what it catches (k.ctx `error`) whatever its fallback shows.

**Owners' results.** A failed `Result` given to an owner is a failure the owner reports as `keel.unexpected` with the error's `code` as its message: a `Handler`'s return (k.fallbacks Handlers) and the value a task's work resolves to (k.task Failures).

**Fixes.** No fix check offers writes a failure nothing reads, and none is offered whose result does not compile; the fixes of a `throw` and a `catch` are k.fixes'. Cleanup that leaves the failure alone is `try`/`finally` (k.errors). State put back on a failure is `if (!r.ok) { undo(); return r }`.

**Run time.** A rejection is handled at run time when a rejection handler is attached to its promise by the time the platform looks: an `await`'s, a combinator's, an owner's. Every other rejection is reported once, whatever check saw:
- on a page, the browser reports it, and `mount` and `resume` give it to their ctx's observers (k.runtime Rejections);
- on a server, E1577 and the health count (k.process); under `keel dev`, E1577 with the thrown text;
- in a `keel` command that evaluates app code, one E1577 record and exit 1 (k.process Stray rejections); in a test, T0001 (k.test-run).
The run time sees neither a handler that swallows nor a failure carried as a value. Those two are what check must refuse, and Taking a failure, E1452 and E1453 are where it does.

**Not held.**
- A failure read into something no person sees: `log(r.error)` where `log` does nothing, a state write nothing renders.
- What k.stored and k.given list as not held: a carrier given to a kernel or plain npm package typed to keep it; a collection of carriers in a property of an object-typed parameter; an object other code made, and a `protected` or public field of an exported class; a `Result` in a store's state; a place read once and stored into again; a reader that is exported or given on and never called; a parameter handed on in a cycle of calls.
- A later rejection of a `Promise.all` whose first rejection was taken: the platform attached the handlers.
- A promise that never settles.
- A carrier typed `any`, or cast in an `unsafe` range to a type that hides it.
- A handler in code check does not read: a kernel package's, a plain npm package's (k.library).

**A new form.** A form found to pass check is classified before a rule is written. One that leaves its rejection for Run time is covered: a rule for it is an early warning, added only when cheap and exact, as k.floating's rules but 5 are. One that attaches a handler, or carries the failure as a value, is a hole in Taking a failure, E1452 or E1453, and is closed there.

**Rules.** E1452 (k.errors) a catch in any form · E1453 a `Result` discarded, returned where it is dropped, or its failure not read, stored, given where its type is lost, or a parameter not read (k.stored, k.given) · E1456 a floating promise (k.floating, k.stored, k.given), an `onError` or an `error` observer that does not read.

**Conformance.**
- In `async function f()` with `load` typed `() => Promise<Result<number, KeelError>>`: `const r = await load(); if (!r.ok) return`, `const r = await load(); if (r.ok) use(r.value)`, `const r = await load(); if (!r.ok) { void r.error }`, `const r = await load(); if (!r.ok) { const e = r.error }` with `e` unread, and `const { ok, value } = await load()` with both names read are one E1453 each at `r` or the pattern, and `if ((await load()).ok) use(1)` one at `(`, message `Result's failure not read: return r, or use r.error`.
- With that `r`: `if (!r.ok) return r`, `if (!r.ok) show(r.error.code)`, `if (!r.ok && r.error.code === 'keel.notFound') use(0)`, `if (!r.ok) switch (r.error.code) { default: use(0) }`, `keep(r)` with `keep` declared `(x: Result<number, KeelError>) => void`, and `const { ok, error } = await load()` followed by `if (!ok) show(error)` are no E1453; `drop(r)` as the only use of `r`, with `function drop(_x: unknown): void {}`, is one E1453 at `r`.
- `observe(ctx, ['error'], () => {})`, `observe(ctx, ['error'], (_e) => {})` and `observe(ctx, ['error', 'net'], (e) => { if (e.kind === 'net') use(1) })` are one E1456 each at the function, message `error observer does not read the event`; `observe(ctx, ['error'], (e) => report(e.error))`, `observe(ctx, '*', () => {})` and `observe(ctx, ['net'], () => {})` are none.
- With `save` typed `() => Promise<void>`, `function drop(_x: unknown): void {}` and `function hand<T>(_x: T): void {}` in `modules/m/drop.ts` and `class Holder { constructor(readonly p: Promise<void>) {} }`, the statements `drop(save())`, `hand(save())` and `String(save())` are one E1456 each at `save`, message `promise given where its type is lost: await it, or type the parameter as a promise`; `const h = new Holder(save())` followed by `await h.p` is no E1456.
- The fix of every E1451 and E1452 fixture that has one gives a file that compiles and holds no E1453.
- A task whose work resolves to `err({ code: 'orders.locked', message: 'm', data: null })` inside a `Boundary` renders its fallback with `keel.unexpected` whose message is `orders.locked`; one that resolves to `ok(1)`, or to `7`, renders none.
- `scope(fn, { onError: () => {} })`, `scope(fn, { onError: (_e) => {} })` and `scope(fn, { onError: (e) => { void e } })` are one E1456 each at the function, message `onError does not read the error`; `(e) => report(e)`, `(e) => { throw e }`, `(e) => { last = e }` with `last` read later, and `onError: h` with `h` from a plain npm package's `.d.ts`, are none.
- In `modules/m/unsafe/a.ts` inside an `unsafe` callback, and in a library's `src/a.ts`, `save().then(() => {}, () => {})`, `save().catch(() => {})`, `await Promise.allSettled([save()])` and `await Promise.any([save()])` are one E1452 each.
- `onClick: () => attempt(save, (x) => (x instanceof RangeError ? Busy.make({}) : undefined))` on a k.ui `Button`, `Busy` an `s.error`, clicked with `save` rejecting `new TypeError('no')`, renders the nearest Boundary's fallback with the thrown value's message, `no`; a handler returning `err({ code: 'orders.locked', message: 'm', data: null })` renders it with message `orders.locked`; one returning `ok(1)` renders none.
- `[1].forEach(() => load())` and `run(() => load())` with `run` typed `(f: () => void) => void` are one E1453 each at the function, message `Result returned where it is dropped`; `onClick: () => load()` on a `Button` is none.
- The messages of E1452 at a `try`/`catch` (each promise form has its own, k.errors Rules), of E1453 at an expression statement or an unread binding, and of E1453 at a `Result` whose failure nothing reads are `catch in app code: cleanup is try/finally, an expected failure is attempt(fn, expect)`, `Result discarded: narrow on r.ok and handle r.error` and `Result's failure not read: return r, or use r.error`.
