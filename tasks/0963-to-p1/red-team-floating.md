# Red team: stray rejections and unread failures in event handlers

Area: E1451 to E1458 (RFC 0245) as an app author meets them in a raw DOM listener, for example in a `hostCode` mark. Personas: A2 product engineer, A3 enterprise lead, A7 tester, L3 service library author, and the agent form of each, who reads every word of a diagnostic.

The skill defines no severity scale, so this file uses three: high (a guarantee breaks silently), medium (a guarantee breaks but the run time still reports it, or the spec and the check disagree), low (wording or a missing hint).

## How the forms were run

Each form ran through `check` from `packages/check` (the engine `keel check` calls) over in-memory files in module `m`, with the type pass on and `@keel/schema` resolved. The scratch folder was a fresh `mkdtemp` folder under the system temp folder and is removed. The CLI itself was not run on a scratch project: `pnpm keel` resolves to an unrelated binary on this machine, and a full project needs an install. The engine is the same one the CLI calls, so the codes below are what `keel check` gives. `declare const el: HTMLElement` and `declare const save: () => Promise<void>` set the scene; `load` is `() => Promise<Result<number, KeelError<'m.t', null>>>`.

## Question 1: which forms pass while a failure is dropped

Refused (E1456 or E1453), for the record: the async arrow given to `addEventListener` (even typed `Handler`, or through a local helper typed `() => Promise<void>` or `() => void | Promise<void>` that calls `addEventListener` inside); `{ handleEvent: async () => {} }`; `el.onclick = async () => {}`; `requestAnimationFrame(async () => {})`; `queueMicrotask(async () => {})`; an array that nothing reads (`ps.push(save())`, also a `let` array and an array of `Promise<Result>`); `Promise.all([...])` as a statement, under `void`, or bound and never read; the `typeof`-tested `all`; an immediately invoked async function in a listener; `settled()` called as a statement or under `void`.

Pass with no diagnostic, each leaving the rejection or the failed `Result` unread:

| Form | Code | What is dropped |
| --- | --- | --- |
| `const ps = []`, `ps.push(save())` in a listener, `const settled = async () => { await Promise.all(ps) }`, `typeof settled` written to an attribute (the fixture's own shape) | none | the rejection reaches the run time only |
| the same array with `use(ps.length)` as the only read | none | the rejection |
| `new Set()` with `s.add(save())`, read through `s.size` | none | the rejection |
| `new Map()` with `m.set('a', save())`, read through `m.size` | none | the rejection |
| `let last; last = save()` with `typeof last` as the only read, or never read at all | none | the rejection |
| `o.p = save()` on an object that is never read, or only handed on | none | the rejection |
| `export const ps = []` pushed to, never read | none | the rejection |
| `ignore(save())` with `ignore = (_p: unknown) => {}` | none | the rejection (spec says "given as a call's argument" owns; k.failures Not held names a promise given to code that ignores it only for a `Result`) |
| `add(ps, save())` where `add` pushes into a parameter array nobody reads | none | the rejection |
| `use(Promise.all([save()]))` with `use` ignoring its argument | none | the rejection |
| `el.addEventListener('click', { async handleEvent() { await save() } })` (an object method) | none | the rejection; k.floating 3 says an object literal's method meets the rule, and the property form `handleEvent: async () => {}` is refused, so two ways to write one thing disagree |
| `setTimeout(async () => {...}, 0)` and `setInterval(async () => {...}, 10)` | none | the rejection (the callback type is `Function`, which the rule does not read) |
| `(async () => {...}) as () => void` given to `addEventListener` | none from E1456 (no `unsafe`; the cast rule is outside this area and was not run) | the rejection |
| `const f: any = async () => {...}` given to `addEventListener` | none, as spec says | the rejection |
| `rs.push(rr())` with `rr(): Result<...>`, `rs` read only through `rs.length` | none | a failed `Result`, which no run time reports |
| `o.r = rr()` on an object that is handed to `use(o)` | none | a failed `Result` |
| `let last = rr()` read only through `typeof last` | none | a failed `Result` |
| `ig(rr())` with `ig = (_r: unknown) => {}` | none; k.failures Not held lists it | a failed `Result` |
| `Promise<Result>` pushed to an array read through `rs.length` | none | a failed `Result` |
| `() => (save(), undefined)` as a listener | none | the rejection |

Findings:

1. Medium. The array, `Set`, `Map`, field, `let` and module-variable stores pass whenever the name has any read, including `.length`, `.size`, `typeof` and a closure nobody calls. The rule asks that a binding be read, not that the promise be read. For a promise this is an early warning missed (the run time still reports the rejection, k.failures Run time). The fixture at `packages/testing/conformance/fixtures/e2e/extra-pages.ts:177-185` shows the cheapest form an agent reaches for. A narrow close that stays cheap and exact: a collection counts as read only where an element, a combinator over it (`Promise.all(ps)`, `ps.map`, `for…of`) or a spread of it is read, not `length`, `size`, `typeof` or a bare mention. Repro: put the fixture's lines in a scratch module and run `check`: no E1456.

2. High. The same stores hide a failed `Result`. k.failures A new form says a form that carries a failure as a value is a hole in E1453 and closes there. A `Result` pushed to an array read only through `.length`, a field of an object handed to a function that ignores it, or a `let` read through `typeof` passes with no code, and no run time ever reports it. Only the last case (`ig(rr())`) is named in Not held. Repro: `const rs: Result<number, KeelError<'m.t', null>>[] = []; el.addEventListener('click', () => { rs.push(rr()) }); use(rs.length)`: no E1453.

3. Medium. `handleEvent() {}` as an `async` object method passes while the same body as a property is refused. k.floating 3 says the method form meets the rule. Repro: `el.addEventListener('click', { async handleEvent() { await save() } })`.

4. Low. `setTimeout` and `setInterval` take an async callback with no diagnostic (rule 3's list reads function types and `on…` properties; the `Function` parameter of these two is outside it). The rejection reaches the run time. Either list them in k.floating 3 or state in k.failures Not held that a callback typed `Function` is outside the rule.

5. Low. The explain text ("Forms: ... an async callback whose type drops it") names the form and no remedy for it. See question 3.

## Question 2: what an author writes for a raw listener that must await

The spec does not say. k.floating lists the owners that make an async function acceptable (a `Handler`, `onClick` in JSX, `on(el, 'click', fn)` of k.runtime, a promise someone reads). k.host-code gives a `hostCode` mark `mount(node, value, out)` with `out.emit` and `out.signal` and says nothing of a raw `addEventListener`. `on` is compiler-only and needs a render owner, so a mark cannot call it. Even a value typed `Handler` is refused when given to `addEventListener`, because the DOM's own listener type drops the result. A mark whose widget needs an awaiting listener therefore has no named owner, and the fixture invented one.

Smallest spec answer, consistent with PRINCIPLES (a failure is read by code or reaches an owner that reports it; one way to do one thing):

- k.host-code gains one sentence under Events: a raw listener in a mark does not await. It calls `out.emit(e)`, and the work is the `Host`'s `onEvent`, a `Handler` the kernel owns (k.fallbacks Handlers), logged, replayed and caught by the nearest `Boundary`. This uses what exists and adds no API.
- Where the work is local to the mark (the fixture's `fetch`), add to `out` one member, `out.listen(type, handler: Handler<[Event]>)`, with the registration removed on `out.signal`, the handler judged as any `Handler` and its rejection or failed `Result` reported to the `Boundary` with `data.at` the element's id. This is the mark's counterpart of `on`. It is one way, and the raw `addEventListener` stays refused for an async function, so no third way appears.
- k.floating 3 names this in a sentence: "a raw DOM listener has no owner for an async function; give the work to a `Handler` (`out.emit`, `out.listen`, JSX, `on`)".

This is a kernel change and so an RFC (the freeze rule prefers an RFC over a workaround). Until it lands, the first bullet is the answer an author and an agent can follow today. The fixture should then emit from the listener and do its `fetch` in the `Host`'s `onEvent`, and lose the `pending` array and the `settled` function.

## Question 3: the refusal's text

Quoted from `check` for `el.addEventListener('click', async () => { await save() })`:

```
E1456 modules/m/wire.ts:3:64 async function given where its promise is dropped (see k.floating)
```

There is no fix. `keel explain E1456` gives: "Forms: a promise as a statement (void too) or tested (!, typeof, if), an unread binding or collection, an async callback whose type drops it, a race loser, an onError or 'error' observer ignoring its event. All but the race are early warnings: the run time reports the rejection too." and the fix line "save() -> await save()".

Neither tells the author what to write instead. The message says what is wrong and not what owns a promise. The explain fix line shows the statement form and not the listener form, which is the form an agent meets most (the agent form reads every word and finds nothing to do). Proposed text, short enough for the budget: message `async function given where its promise is dropped: give it to a Handler (on, out.listen, JSX) or await it in a caller`, and explain fix line for this form `el.addEventListener('click', () => { out.emit(e) })`, with the work in the `Host`'s `onEvent`. The array workaround that passes today is the opposite of the advice the message should give.

Severity of the missing remedy: medium for the agent form (the fixture shows an agent chose the bypass), low for the human form.

## Backlog lines (one per finding, for the maintainer to append under `## Red team`)

- E1456/E1453 read a collection or binding as read when only `.length`, `.size`, `typeof` or an uncalled closure mentions it, so a dropped rejection or a failed `Result` passes (high for `Result`, medium for a promise); repro: the shapes in the table above, or `packages/testing/conformance/fixtures/e2e/extra-pages.ts:177-185`.
- `async handleEvent() {}` as an object method given to `addEventListener` passes while `handleEvent: async () => {}` is E1456; repro: `el.addEventListener('click', { async handleEvent() { await save() } })` (medium).
- `setTimeout`, `setInterval` accept an async callback with no diagnostic (low).
- A raw listener in a `hostCode` mark that must await has no named owner in k.host-code or k.floating, and E1456's message and explain text give no remedy (medium); proposal above.
