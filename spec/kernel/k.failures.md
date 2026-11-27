# k.failures: Failures
status: implemented

**Principle.** A failure is either handled by code that reads it or reaches an owner that reports it; no form discards one. It holds in three layers, each checkable: what `keel check` refuses (Sinks, Taking a failure), what the run time reports whatever check missed (Run time), and what neither holds (Not held).

**Sinks.** A carrier is a value that may hold a failure: a promise (its rejection), a `Result` or a promise of one (its `err`), an `error` event. Through its type pass, check follows each carrier app code makes to one of four sinks:
1. taken: a promise awaited (`await`, `for await`); a `Result` whose failure is read (Taking a failure);
2. returned, to a caller the same rule then judges;
3. given to an owner that reports: a `task` (k.task), a `Handler` (k.errors Handlers), a `resource`, or a loader, action, guard or runner the kernel awaits;
4. given to other code: a call's argument, or a binding, property or element something reads. Check follows it no further, whatever the parameter's type (`unknown`, a type parameter, a promise): that code holds it. A promise it lets go still rejects into Run time, and a handler it attaches is judged where it is written. So no list of allowed callees exists, and a library declares nothing to be handed a promise.
A carrier that reaches no sink is discarded. A promise is E1456, in the forms k.floating lists. A `Result` is E1453: one that is a statement's value or an unread binding's initializer (`Result discarded: narrow on r.ok and handle r.error`); one a function returns where the type it meets drops the return value, as k.floating 3 reads that type, a `Handler` aside (at the function, `Result returned where it is dropped`); and one whose failure nothing reads.

**Reading.** A failure is a `Result`'s `error`, the parameter of a scope's `onError`, or the event an observer naming `'error'` receives. Code reads it when the failure, a property reached from it or a name destructured from it is given as a call's argument or called, returned, thrown, written to a binding, property or element that is itself read, or, for a `KeelError`'s `code`, compared with a string literal or switched on, so that which failure it is decides what runs. A failure that is absent, `_`-named, tested only for truth, or used only in a discarded expression or under `void` is not read.

**Taking a failure.** Code that takes a failure out of its carrier stands in for an owner, so it reads the failure or is refused, in every file E1456 reads (k.floating Scope):
- a `Result`, `attempt`'s among them: its failure is read where `r.error` is read or `r` itself reaches sink 2, 3 or 4; reading only `r.ok` or `r.value` is E1453 at the declaration's name or pattern, or at the expression where none is bound, `Result's failure not read: return r, or use r.error`;
- a scope's `onError` written as a function that does not read its parameter: E1456 at the function, `onError does not read the error`;
- an observer naming `'error'` (k.ctx Observers) written as a function that does not read its parameter: E1456 at the function, `error observer does not read the event`; one given `'*'` takes no error and is not judged;
- an `onError` or observer given by name is judged by its declaration in a file E1456 reads, else counted as reading.
A `catch` clause, a rejection handler (`.catch(g)`, `.then(f, g)`), `Promise.allSettled` and `Promise.any` take a rejection where no reading rule reaches, so each is refused whole: E1452 (k.errors), `unsafe` ranges included. `attempt` is the one catch, and what it gives is a `Result`. A `Boundary` reports what it catches (k.ctx `error`) whatever its fallback shows.

**Owners' results.** A failed `Result` given to an owner is a failure the owner reports as `keel.unexpected` with the error's `code` as its message: a `Handler`'s return (k.errors Handlers) and the value a task's work resolves to (k.task Failures).

**Fixes.** No fix check offers writes a failure nothing reads, and none is offered whose result does not compile.
- E1452 at a `try`/`catch` whose clause does not read its binding (none bound, `_`-named, or unread by Reading): the fix removes the `try` and the clause and keeps the block's statements (with a `finally`, it removes the clause alone), so the throw reaches its owner; it never writes an `attempt`.
- E1452 at one whose clause reads its binding `e`: the `attempt` rewrite, its failed branch opening `const e = attempted.error`; a closing `throw e` becomes `return attempted` where the function's return type takes it, else there is no fix.
- E1451's `return err(…)` only where the thrown value is a `KeelError` and the function's return type takes the `Result`.
Cleanup that leaves the failure alone is `try`/`finally` (k.errors). State put back on a failure is `if (!r.ok) { undo(); return r }`.

**Run time.** A rejection is handled at run time when a rejection handler is attached to its promise by the time the platform looks: an `await`'s, a combinator's, an owner's. Every other rejection is reported once, whatever check saw:
- on a page, the browser reports it, and `mount` and `resume` give it to their ctx's observers (k.runtime Rejections);
- on a server, E1577 and the health count (k.deploy Process); under `keel dev`, E1577 with the thrown text;
- in a `keel` command that evaluates app code, one E1577 record and exit 1 (k.cli Stray rejections); in a test, T0001 (k.test-run).
The run time sees neither a handler that swallows nor a failure carried as a value. Those two are what check must refuse, and Taking a failure, E1452 and E1453 are where it does.

**Not held.**
- A failure read into something no person sees: `log(r.error)` where `log` does nothing, a state write nothing renders, a `Result` given to code that ignores it.
- A later rejection of a `Promise.all` whose first rejection was taken: the platform attached the handlers.
- A promise that never settles.
- A carrier typed `any`, or cast in an `unsafe` range to a type that hides it.
- A handler in code check does not read: a kernel package's, a plain npm package's (k.library).

**A new form.** A form found to pass check is classified before a rule is written. One that leaves its rejection for Run time is covered: a rule for it is an early warning, added only when cheap and exact, as k.floating's rules but 5 are. One that attaches a handler, or carries the failure as a value, is a hole in Taking a failure, E1452 or E1453, and is closed there.

**Rules.** E1452 (k.errors) a catch in any form · E1453 a `Result` discarded, returned where it is dropped, or its failure not read · E1456 a floating promise (k.floating), an `onError` or an `error` observer that does not read.

**Conformance.**
- In `async function f()` with `load` typed `() => Promise<Result<number, KeelError>>`: `const r = await load(); if (!r.ok) return`, `const r = await load(); if (r.ok) use(r.value)`, `const r = await load(); if (!r.ok) { void r.error }`, `const r = await load(); if (!r.ok) { const e = r.error }` with `e` unread, and `const { ok, value } = await load()` with both names read are one E1453 each at `r` or the pattern, and `if ((await load()).ok) use(1)` one at `(`, message `Result's failure not read: return r, or use r.error`.
- With that `r`: `if (!r.ok) return r`, `if (!r.ok) show(r.error.code)`, `if (!r.ok && r.error.code === 'keel.notFound') use(0)`, `if (!r.ok) switch (r.error.code) { default: use(0) }`, `use(r)` and `const { ok, error } = await load()` followed by `if (!ok) show(error)` are no E1453.
- `observe(ctx, ['error'], () => {})`, `observe(ctx, ['error'], (_e) => {})` and `observe(ctx, ['error', 'net'], (e) => { if (e.kind === 'net') use(1) })` are one E1456 each at the function, message `error observer does not read the event`; `observe(ctx, ['error'], (e) => report(e.error))`, `observe(ctx, '*', () => {})` and `observe(ctx, ['net'], () => {})` are none.
- With `save` typed `() => Promise<void>`, `function drop(_x: unknown): void {}` and `function hand<T>(_x: T): void {}` in `modules/m/drop.ts` and `class Holder { constructor(readonly p: Promise<void>) {} }`, the statements `drop(save())`, `hand(save())`, `String(save())` and `use(new Holder(save()))` are no E1456.
- In an `async` function of inferred return type, `try { await save() } catch {}` is one E1452 whose fix leaves `await save()` and no `attempt`; `try { await save() } catch (e) { undo(); throw e }` is one E1452 whose fix holds `const e = attempted.error` and `return attempted`; the same statement in a function declared `Promise<void>` is one E1452 with no fix.
- The fix of every E1451 and E1452 fixture that has one gives a file that compiles and holds no E1453.
- A task whose work resolves to `err({ code: 'orders.locked', message: 'm', data: null })` inside a `Boundary` renders its fallback with `keel.unexpected` whose message is `orders.locked`; one that resolves to `ok(1)`, or to `7`, renders none.
- `scope(fn, { onError: () => {} })`, `scope(fn, { onError: (_e) => {} })` and `scope(fn, { onError: (e) => { void e } })` are one E1456 each at the function, message `onError does not read the error`; `(e) => report(e)`, `(e) => { throw e }`, `(e) => { last = e }` with `last` read later, and `onError: h` with `h` from a plain npm package's `.d.ts`, are none.
- In `modules/m/unsafe/a.ts` inside an `unsafe` callback, and in a library's `src/a.ts`, `save().then(() => {}, () => {})`, `save().catch(() => {})`, `await Promise.allSettled([save()])` and `await Promise.any([save()])` are one E1452 each.
- `onClick: () => attempt(save)` on a k.ui `Button`, clicked with `save` rejecting, renders the nearest Boundary's fallback with `keel.unexpected` whose message is `keel.unexpected`; a handler returning `err({ code: 'orders.locked', message: 'm', data: null })` renders it with message `orders.locked`; one returning `ok(1)` renders none.
- `[1].forEach(() => load())` and `run(() => load())` with `run` typed `(f: () => void) => void` are one E1453 each at the function, message `Result returned where it is dropped`; `onClick: () => load()` on a `Button` is none.
- The messages of E1452, of E1453 at an expression statement or an unread binding, and of E1453 at a `Result` whose failure nothing reads are `catch in app code: let it reach the Boundary, or attempt(fn) and narrow r.ok`, `Result discarded: narrow on r.ok and handle r.error` and `Result's failure not read: return r, or use r.error`.
