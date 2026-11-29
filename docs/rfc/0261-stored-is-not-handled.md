# RFC 0261: stored is not handled

Status: draft, amended after a break-it review of the text (B1 to B3, M1 to M3 and its minor points) and one of the build (D21 to D28). The decision to close the ways around E1453 and E1456 is the orchestrator's (the plan's D264); this RFC is the exact rule. Adds k.stored (a stored promise or `Result`: places, what reads one, used functions), k.given (one handed on: a lost type, parameters, containers) and k.host-work (`out.task`). Amends k.floating (rules 1 to 3, Owners, Scope, Conformance), k.failures (Sinks 4, Not held, Rules, two clauses), k.errors (E1453's line, Not held), k.host-code (`out`), k.task (one sentence), the `state` and `ui` area maps, and two glossary entries (`floating promise`, `task`). No new code: E1453 and E1456 gain forms and messages. From `tasks/0963-to-p1/red-team-floating.md`.

Personas: A2 and its agent form (the listener that must await; reads every word of a refusal), A3 (a rule that holds without review), A7 (a red check names its cause), L2 and L3 (host element code that wraps an outside library), F1 (what a later change costs), L6 (a plain npm package's `any`).

## Decisions
- D1: stored is not handled. A promise or a `Result` put in a name, a collection or a property is read only where its outcome is read: awaited, its `error` read, returned, or given where the type it meets keeps it. `.length`, `.size`, `typeof`, a test and a bare mention read nothing.
- D2: the rule reads syntax and types in one file. It names places (what may hold a carrier), reading positions (what counts) and used functions (where a read counts). No rule here follows what a run reaches.
- D3: a carrier goes only where the type it meets keeps it. Given to `unknown`, `any`, or a type parameter the call's result does not carry, it is refused at the argument: E1456 for a promise, E1453 for a `Result`. `Promise<unknown>` keeps a promise and loses its `Result`.
- D4: where check reads the code that took a carrier, that code is held to read it. A parameter typed as a promise, a `Result` or a collection of them is a place, and so is each promise or `Result` property of an object-typed parameter, a component's props among them.
- D5: an export exempts nothing. An exported place is judged in its own file; a module keeps a carrier behind a function.
- D6: a read counts only in a function that is used: called, returned, exported, bound to a used name, or given where the type it meets is a function type. A function under `typeof`, given to `unknown`, or kept in an object nothing calls holds no read.
- D7: k.floating 3 reads through a cast, reads `Function` (`setTimeout`, `setInterval`) as a type that drops, reads a `const`, `let` or `var` name's written type (`const f: any = async …`), and names the `handleEvent` method. A comma operand but the last floats wherever it is written.
- D8: awaiting work in host element code has one owner, a task: `out.task(work)`. A raw listener there is never `async`; it calls `out.emit(e)` for the app or `out.task(work)` for the code's own work. No `out.listen`.
- D9: each refusal names what is accepted at that spot. A listener, a timer, an export and a parameter each have their own message; in a `hostCode` `mount` the listener's carries a fix.
- D10: no migration notes (nothing is released). The honest patterns keep a form, shown below.
- D11: reads are a least set. A move from one place to another counts only when the receiving place has a read, so a cycle of moves reads nothing; the diagnostic sits where the moves end.
- D12: a destructuring or a `for…of` reads only when a name it binds is itself a place; a callback's returned element counts only through the call's own result.
- D13: a `Signal` or `Computed` of a direct type is a place, and a name bound to a call that carried a carrier on (`box(p)`, `new Holder(p)`) is one. What stays outside is listed under Not held with its reason, a `Result` case included.
- D14: an ambient `declare const m: Promise<…>` is no place (nothing is stored by this code), and a place this code never stores into is not reported (nothing can be dropped).
- D15: `const p = save(); void p` is one E1456, at the place, and none at the statement.
- D16: `let p: unknown = save()` is refused at the value, as a carrier given to `unknown` is refused at an argument; the name is no place, so `await p` afterwards reads nothing.
- D17: a `Result` in a store's state stays not held; the entry names one shape, `last: s.result(s.number(), Locked)` written by a transaction's `st.last = r` and read by no selector.
- D18: every clause that refuses names its message: a return and a name with a written type that keeps none have their own, and a field has a name's.
- D19: `keel explain` of E1456 and E1453 fits k.explain's 120 tokens.
- D20: a read counts in the function that declares its place or a used function inside it, so a parameter is judged in its own function whether or not that function is called. The failed half of a `Result` alone (`Err | undefined`, a `Result` narrowed by `!r.ok`) is a `Result`. A constructor's parameter property is no place: the instance holds it. A timer is `Function`, or the parameter of `setTimeout` or `setInterval` whatever its typing.

- D21: a value that still keeps a `Result` where an expression statement ends, bare or awaited, is discarded there as a `Result` statement is: a collection given to a combinator (`await Promise.all(items.map((i) => saveItem(i)))`), an array literal, an iterator's step, a comma's operand, and a call whose result is an object with a `Result` property. The main line passed these forms before this RFC.
- D22: a function is held to the function type it meets, the default library's aside. A parameter it takes a direct type from is a place with or without a written type, and a function that declares no parameter for one is refused at the function, with its own message. A default value is a stored value and the parameter its place. A function declared with no body is not held.
- D23: a collection of object types with a property that is direct and keeps a `Result` is direct, to that one level; a name whose written type keeps a carrier and whose initializer is an object literal holding such a property is a place. A promise in a property of an object in a collection stays not held: its rejection reaches Run time, and the rule would refuse a list of jobs read for another field.
- D24: a function given by name to a method (Reads 7) is judged as a literal is: its parameter's reads other than a return count, and what it returns counts through the call's own result.
- D25: a value assigned to a property whose written type keeps none is refused at the value, whatever object holds the property. A `Result` in the `initial` given to `store()` is store state.
- D26: a tuple's pattern that binds no name for a member keeping the carrier reads nothing. An assignment to a place is the place where it stands (`return (cached ??= load())`). A field read by a pattern of its instance (`const { items } = this`) moves to the name bound, and the rest of a pattern that holds a carrier property is a place. A bound function (`tick.bind(null)`) is read as the function.
- D27: a getter's carrier, and a parameter handed on only in a cycle of calls, stay not held.
- D28: one case under "not held" is one edit from the fixture's form: `export` on a reader nothing calls. A module's exports are other files' to call, and one file's verdict does not depend on them (D2, D5).
- D29: what a type keeps is read through the object types of one declaration five deep at most. A generic type that grows as it expands (Playwright's `expect`, whose `resolves` holds the matchers of a promise of the value) is a new type at every level, and a walk without the bound never ends.
- D30: every walk of the rule over types ends by construction. The bound of D29 holds in each walk (what is direct, what a type keeps, a parameter's carrier properties, what a statement's call holds), and types that name each other keep what any of them keeps: a cycle is read again until no type takes a new bit, so the verdict does not hang on which type is read first. A parameter's property walk enters no type twice on the way. A member of an object literal met again while its sites are gathered adds none.
- D31: a call or `new` whose result holds a `Result` in a direct property is judged where its type is lost, as a bare `Result` is; one deeper is not held, the depth Containers reads. Returned to a caller with no written return type, or under one that keeps it, it is read.

## Problem
RFC 0245 closed stored promises with one test: does anything read the name. The red team (`tasks/0963-to-p1/red-team-floating.md`) ran 20 forms that pass that test while the outcome is dropped. A read of `ps.length`, `s.size` or `typeof last` counts as a read of the promise. An argument counts as passed on whatever the parameter's type, so `ignore(save())` with `ignore = (_p: unknown) => {}` passes. An export counts as read elsewhere. A closure nobody calls counts as a reader.

For a promise each of these is an early warning missed: the run time still reports the rejection. For a `Result` it is a broken guarantee. `rs.push(rr())` with `rs` read through `rs.length` gives no E1453, and no run time ever reports a failed `Result`. k.failures says a form that carries a failure as a value is a hole in E1453 and is closed there.

Four smaller holes sit in k.floating 3. `{ async handleEvent() {} }` passes while `{ handleEvent: async () => {} }` is refused. `setTimeout(async …)` passes because its parameter is `Function`. `(async () => {}) as () => void` passes. `const f: any = async () => {}` passes.

The last finding is the one an agent meets. A raw `addEventListener` in a `hostCode` mark whose handler must await has no named owner: `on` is compiler-only, a `Handler` given to the DOM is still refused, and k.host-code is silent. The message says what is wrong and names nothing to write. A conformance fixture (`packages/testing/conformance/fixtures/e2e/extra-pages.ts:177-185`) shows what an agent then does: it pushes the promise into an array and reads the array through `typeof`.

## Proposal

### 1. Places and reads (k.stored)
k.stored judges two of k.failures' carriers: a promise and a `Result` (a promise of one is both). Four definitions carry the rule.

Keeps. A type is direct when it is a promise or a `Result`; an array, tuple, `Set`, `Map` (key or value), `WeakMap`, `WeakSet`, their `Readonly` forms, `Iterable`, `Iterator`, `Record` or index signature of a direct type; a `Signal` or `Computed` of one; or a union with a direct member. A type keeps a carrier when it is direct or an object type (a default library's aside) with a property that keeps one. A function type, `any`, `unknown` and a type parameter keep none. A value that keeps a `Result` is kept only by a type that keeps a `Result`.

Places. A place is a name declared in a file E1456 reads: a `const`, `let` or `var` name, a destructured or `for…of` name, exported or not, whose declared type is direct or whose initializer or an assigned value is; a name bound to an object made here (an object literal with a property that keeps a carrier, or a call or `new` whose result carries an argument on); a parameter, and a promise or `Result` property of an object-typed parameter (section 2, k.given); a class field of direct type that is `private`, `#`, or in a class that is not exported.

Reads. A use of a place is its name with the member reads, element reads and method calls after it, as far as the type still keeps a carrier (`ps`, `o.p`, `m.get(k)`, `ps.filter(f)`, `s.get()`). The use reads the outcome in seven positions:

| # | Position | Example |
| --- | --- | --- |
| 1 | awaited | `await p`, `for await (const x of ps)` |
| 2 | a `Result` whose `error` is read | `if (!r.ok) show(r.error.code)` |
| 3 | returned, where a written return type keeps it | `return hit` |
| 4 | given where the type it meets keeps it | `Promise.all(ps)`, `inflight.set(key, p)` |
| 5 | moved to another place, directly or inside a literal | `const hit = inflight.get(key)` |
| 6 | moved to a bound name that is itself a place | `for (const p of ps) await p` |
| 7 | the receiver of a method given a function literal whose parameter has a read of position 1, 2, 4, 5 or 6 | `rs.map((r) => (r.ok ? null : r.error))` |

Every other position reads nothing. In position 7 an element the callback returns counts only through the call's own result, when that keeps a carrier and stands in a position of the table: `rs.every((r) => r)` gives a boolean and reads nothing.

Least set. The places with a read are the least set such that a place is in it when one use stands in position 1 to 4 or 7, or a use moves it (5, 6) to a place in it. `p = p`, `ps = ps.filter(alive)` and `b = a` beside `a = b` read nothing. Of the places with no read, the one where the moves end is reported, and each place of a cycle.

Used functions. A read counts only at a module's top level or in a function that is used. A function, named or literal, is used where, in code that itself counts, it is called (a call inside its own body aside), returned, exported, bound to a name that is used, or given where the type it meets is a function type. A method or a function-valued property is used where it is called by name, or where its class or object literal is exported, returned or given where the type has that member as a function type.

### 2. What happens at each boundary
| Boundary | Rule | Refused example | Code |
| --- | --- | --- | --- |
| Function parameter, at the call | The argument is given on where the parameter's type keeps it. Where that type keeps it only through a type parameter of the function called, only when the call's result keeps a carrier; the result then stands for the argument, and a name it initializes is a place. | `ignore(save())`, `ignore: (_p: unknown) => void`; `const x = box(save()); use(x)` | E1456 at `save`; E1456 at `x` |
| Function parameter, in the function | A parameter whose written type is direct is a place. A parameter of an object type declared in a file E1456 reads is a place for each promise or `Result` property, at any depth through such types. | `function count(running: Set<Promise<void>>) { return running.size }`; `(_b: { r: Result<…> }) => {}` | E1456 at `running`; E1453 at `_b` |
| Component props | The same: `props` is an object-typed parameter. The attribute is given on by the prop's type. | `function Child(props: { p: Promise<void> }) { … }` that never reads `props.p` | E1456 at `props` |
| Return | `return`, an arrow's expression body and `yield` read it, and the caller is judged. A written return type that keeps none loses it. | `function f(): unknown { return save() }` | E1456 at `save` |
| Export | Judged in its own file. A use in an importing file does not count. | `export const ready = save()` | E1456 at `ready` |
| Collection | A place by its type, a `Map`'s key included. A store's receiver, `.length` and `.size` read nothing. An element taken (`m.get(k)`, `ps.shift()`, `for…of`) is judged in turn. | `ps.push(save()); use(ps.length)` | E1456 at `ps` |
| Kernel container | A `Signal` or `Computed` of a direct type is direct. `s.get()` is a use that keeps the carrier. | `const g = signal<Promise<void> \| null>(null); g.set(save())` | E1456 at `g` |
| Field | A class field of direct type is a place when `private`, `#`, or in a class that is not exported; read by a property read naming it, in its class or its file. A name bound to an object literal that keeps a carrier is a place. | `o.p = save(); use(o)` | E1456 at `o` |
| Object from other code | A carrier stored through a parameter's collection property, in an object a call returned, or in a `protected` or public field of an exported class. | none | not held |
| Closure | A read counts only in a used function. | `const settled = async () => { await Promise.all(ps) }` with only `typeof settled` or `use(settled)` | E1456 at `ps` |
| Cast | Under `as`, `satisfies`, a type assertion or `!` an expression is read by its operand's type. | `const p = save() as unknown; use(p)` | E1456 at `p` |
| Statement | A value that still keeps a `Result` where an expression statement ends, bare or awaited, is discarded. | `await Promise.all(items.map((i) => saveItem(i)))`, `[rr()]`, `mk()` returning `{ id, r: Result<…> }` | E1453 at the expression |
| Function given to a function type | Held to that type's parameters, the default library's aside: a parameter it takes a direct type from is a place, and a function that declares none for one is refused. | `const sink: (r: R) => void = () => {}`, `each(() => {})`, `{ take() {} }` for `take(r: R)` | E1453 at the function |
| Default value | A stored value; the parameter is its place. | `function g(r = rr()) {}`; `function g(p: unknown = rr()) {}` | E1453 at `r`; E1453 at `rr` |
| Object in a collection | A collection of object types with a property that is direct and keeps a `Result` is direct. | `const out = xs.map((n) => ({ n, r: rr() })); use(out.length)` | E1453 at `out` |
| Callback given to a host API | k.floating 3: a function returning a promise, where the type it meets drops it. `Function` drops. An object literal's `handleEvent`, property or method, meets the listener type. | `setTimeout(async () => {}, 0)`, `{ async handleEvent() {} }` | E1456 at `async` |

### 3. The honest patterns, each passing
I walked each against the amended text; none was run, since the rule is not built.

Batching, then awaiting. `Promise.all` takes the array through a type parameter and its result is a promise, which is awaited.

```ts
const ps = orders.map((o) => save(o))
await Promise.all(ps)
```

A batch of `Result`s. `rs` moves to `r` (position 6, `r` a place), and `r` is returned.

```ts
const rs = await Promise.all(orders.map((o) => load(o)))
for (const r of rs) if (!r.ok) return r
```

A queue drained later, by `splice` or by `shift`. Each taken value still keeps the promises and is awaited; the methods sit in an exported object, so they are used.

```ts
// modules/uploads/uploads.ts
const queue: Promise<void>[] = []
export const uploads = {
  add(file: File) {
    queue.push(send(file))
  },
  async drain() {
    while (queue.length > 0) await queue.shift()
  },
}
```

A cache of work in flight. `inflight.get(key)` moves an element to `hit`, which is returned; `p` is given to `set`, whose parameter is `Promise<Row>`, and returned.

```ts
// modules/rows/rowOnce.ts
const inflight = new Map<string, Promise<Row>>()
export function rowOnce(key: string): Promise<Row> {
  const hit = inflight.get(key)
  if (hit !== undefined) return hit
  const p = loadRow(key)
  inflight.set(key, p)
  return p
}
```

A busy guard. `busy` is compared, which reads nothing, and returned, which does.

```ts
let busy: Promise<void> | null = null
export function saveOnce(): Promise<void> {
  if (busy !== null) return busy
  busy = save().finally(() => {
    busy = null
  })
  return busy
}
```

A pool. `running` is given to `Promise.race` and to `Promise.all`, each awaited. k.floating 5 is reported at an element of the array literal given to `race`, which is what the check reads today; a set whose promises are all awaited after the race drops no loser.

```ts
const running = new Set<Promise<void>>()
for (const job of jobs) {
  const p = job()
  running.add(p)
  if (running.size >= 4) await Promise.race(running)
}
await Promise.all(running)
```

A retry. `r` is tested, reassigned from a call and returned.

```ts
let r = await load()
for (let i = 0; !r.ok && i < 3; i++) r = await load()
return r
```

A library function returning a `Result`. Nothing changes: `if (!r.ok) return r` is sink 2, and the caller is judged where it calls.

A returned promise the caller owns, and a promise a module starts once behind a function:

```ts
const started = start()
export const ready = () => started
```

Work serialised in order. A chain moved only into itself, `let chain = Promise.resolve()` with `chain = chain.then(step)`, is a cycle of moves and is refused at `chain` (k.stored Least set): a rejection in it is seen by nobody. The accepted form is a queue of steps that an owner drains, awaiting each, so every step's outcome is read where it runs:

```ts
// modules/steps/steps.ts
const queue: (() => Promise<void>)[] = []
export const steps = {
  add(step: () => Promise<void>) {
    queue.push(step)
  },
  async drain() {
    for (let step = queue.shift(); step !== undefined; step = queue.shift()) await step()
  },
}
```

Background work on a server. A server has no task (k.task Where it runs): work that outlives the call that starts it is a job, a runner, or the request's own awaited work. A callback of outside code (a storage watch, a driver's listener) starts nothing itself and parks no promise in a field: it puts a step in the queue of the request that owns it, and that request's loader takes the steps one at a time and awaits each. `@keel/std-channels` is written so: a stream's deliveries, a save the storage watch reports among them, are steps in the stream's inbox, and the live loader that serves the stream awaits each before it yields the event.

```ts
// a live loader's body
const inbox = queueOf<() => Promise<Event | undefined>>()
const leave = join(hub, { saved: (store, head) => inbox.push(() => deliver(store, head)) })
try {
  for (;;) {
    const step = await inbox.next(signal)
    if (step === undefined) return
    const event = await step()
    if (event !== undefined) yield ok(event)
  }
} finally {
  leave()
}
```

`Promise.race` with a timeout. Unchanged: k.floating 5 passes it when each operand is a promise of a `Result`, or a name awaited again after the race.

A debounced save. No carrier is stored, so k.stored judges nothing. The form with an `async` callback, `setTimeout(async () => { await save() }, 300)`, is refused by D7; it is a row of the finding. What is accepted: in host element code `setTimeout(() => out.task(() => save()), 300)`, and in app code a task whose work awaits `ctx.clock.after(300, signal)` and then `save()`, which the timer's message names.

### 4. The forms in the finding's table and in the review, each refused or named

`save` is `() => Promise<void>`, `rr` is `() => Result<…>`, `use` and `ignore` take `unknown`. Positions are the first character of the named token; a place is reported where it is declared.

| Form | Now | At |
| --- | --- | --- |
| `ps.push(save())` in a listener, `settled` awaiting `Promise.all(ps)`, only `typeof settled` | E1456 | `ps` |
| the array read through `use(ps.length)` | E1456 | `ps` |
| `s.add(save())`, read through `s.size` | E1456 | `s` |
| `m.set('a', save())`, read through `m.size` | E1456 | `m` |
| `let last; last = save()`, read through `typeof last` or never | E1456 | `last` |
| `o.p = save()`, `o` never read or handed to `use(o)` | E1456 | `o` |
| `export const ps`, pushed to, never read | E1456 | `ps` |
| `ignore(save())` | E1456 | `save` |
| `add(ps, save())`, `add` pushing into its parameter | E1456 | the parameter `ps` of `add` |
| `use(Promise.all([save()]))` | E1456 | `Promise` |
| `{ async handleEvent() { await save() } }` given to `addEventListener` | E1456 | `async` |
| `setTimeout(async …)`, `setInterval(async …)` | E1456 | `async` |
| `(async () => {…}) as () => void` given to `addEventListener` | E1456 | `async` |
| `const f: any = async () => {…}` | E1456 | `async` |
| `rs.push(rr())`, read through `rs.length` | E1453 | `rs` |
| `o.r = rr()`, `o` handed to `use(o)` | E1453 | `o` |
| `let last = rr()`, read through `typeof last` | E1453 | `last` |
| `ig(rr())`, `ig = (_r: unknown) => {}` | E1453 | `rr` |
| `Promise<Result>` pushed to an array read through `rs.length` | E1453 | `rs` |
| `() => (save(), undefined)` as a listener | E1456 | `save` |

An untyped `const ps = []` is `any[]` to the checker where `push` is called, so `ps.push(save())` is refused at `save` as a lost type; the author writes `const ps: Promise<void>[] = []` and the table's rows then apply.

From the review. The last column is the clause that holds the case.

| Form | Now | At | Clause |
| --- | --- | --- | --- |
| `use(typeof (async () => { await Promise.all(ps) }))` as the only reader | E1456 | `ps` | k.stored 3 |
| `const hooks = { settled: async () => {…} }`, `hooks` never called | E1456 | `ps` | k.stored 3 |
| `use(settled)` as the only use of the reader | E1456 | `ps` | k.stored 3 |
| a reader called only from its own body | E1456 | `ps` | k.stored 3 |
| `ps = ps.filter(alive)` | E1456 | `ps` | k.stored 5 |
| `p = p` | E1456 | `p` | k.stored 5 |
| `b = a; a = b` | E1456 | `a` and `b` | k.stored 5 |
| `const { length } = ps; use(length)` | E1456 | `ps` | k.stored 6 |
| `const [] = ps` | E1456 | `ps` | k.stored 6 |
| `for (const [k] of m) use(k)` | E1456 | `m` | k.stored 6 |
| `use(rs.every((r) => r))` | E1453 | `rs` | k.stored 8 |
| `sink({ r: rr() })`, `sink = (_b: { r: Result<…> }) => {}` | E1453 | `_b` | k.given 5 |
| `<Child p={p} />`, `Child` never reading `props.p` | E1456 | `props` in `Child` | k.given 6 |
| `signal<Promise<void> \| null>(null).set(save())` | E1456 | `signal` | k.given 12 |
| `const g = signal<…>(null); g.set(save())`, `g` never read | E1456 | `g` | k.stored 1 |
| `const x = box(save())`, `x` handed to `use(x)` | E1456 | `x` | k.given 8 |
| `new Map<Promise<void>, true>()` given `k.set(save(), true)` | E1456 | `k` | k.stored 1 |
| `export const ready = save()` | E1456, the export message | `ready` | k.stored 11 |
| `count(running: Set<Promise<void>>)` reading `running.size` | E1456, the parameter message | `running` | k.given 4 |
| `setTimeout(async …)` | E1456, the timer message | `async` | k.floating 17 |
| `const run = settled; await run()` | none: a function bound to a used name is used | | k.stored 4 |
| a `protected` field drained by a subclass in the same file | none | | k.stored 12 |
| a `protected` field of an exported class, no reader | none: not held | | k.stored 12 |
| `await ps[0]` with more in `ps`; a `push` after the drain | none: not held | | k.stored 14 |
| `box.ps.push(save())`, `box` a parameter | none: not held | | k.given 10 |
| `await Promise.all(items.map((i) => saveItem(i)))`, `[rr()]`, `mk()` as statements | E1453 | the expression | k.failures 12 |
| `const [a] = await Promise.all([prr(), prr()])` | E1453 | `await` | k.failures 12 |
| `const sink: (r: R) => void = () => {}`, `each(() => {})`, `{ take() {} }` | E1453 | the function | k.given 14 |
| `each((r) => {})` | E1453, the parameter message | `r` | k.given 14 |
| `function g(r = rr()) {}`; `function g(p: unknown = rr()) {}` | E1453 | `r`; `rr` | k.given 15 |
| `xs.map((n) => ({ n, r: rr() }))` bound and read through `.length`; `{ id; r: R }[]` pushed to; `Map<string, { r: R }>` set | E1453 | the name | k.given 16 |
| `const cfg: { writes: Map<string, R> } = { writes: new Map() }` stored into, read through `.size` | E1453 | `cfg` | k.given 16 |
| `class S { last?: R }`, not exported, with `s.last = rr()` | E1453 | `last` | k.failures 13 |
| `rs.map(codeOf)`, `rs.forEach(report)`, the named function reading `r.error` | none | | k.failures 13 |
| `() => (cached ??= load())`; `const { items } = this` then awaited | none | | k.given 17 |
| `setTimeout(tick.bind(null))`, `tick` an `async` function | E1456, the timer message | `tick` | k.failures 14 |
| `const { n, ...others } = o; use(others)`, `o` a parameter with a `Result` property | E1453 | `others` | k.failures 14 |
| `sink(rr())`, `declare function sink(r: R): void` | none: not held | | k.given 14 |
| `xs.map((n) => ({ n, done: save() }))` read through `.length` | none: not held | | k.given 16 |
| `function loop(p: Promise<void>) { loop(p) }` | none: not held | | k.given 11 |

### 5. The raw listener: `out.task(work)` (k.host-work)
The red team offered three answers. I weighed each against the principles and the personas.

The listener calls `out.emit` and the work lives in the `Host`'s `onEvent`. This is what `customElement` already does, and it stays the one way an event reaches the app: logged, recorded, replayed (PRINCIPLES 6 and 10). It fails L3's fifth question. A mark wraps an outside library, and the awaiting work is often a call into that library: a script it loads, a method that returns a promise, a fetch only the outside code may make. The library's object lives in the mark's state, where `onEvent` cannot reach it. With `emit` alone that work has no form, and the author reaches for the array.

A new `out.listen(type, Handler)`. It owns a DOM listener and nothing else. An outside library's own callback (`map.on('click', …)`), a timer and an awaiting step in `mount` stay without an owner, so the wall moves one step. It is also a second listener API beside `on` and JSX, and `customElement`'s raw `addEventListener` would stay beside it: two ways to listen in a mark (PRINCIPLES 1).

A sentence in k.floating and no owner. It tells the author what is refused and leaves nothing to write.

Chosen: one member on `out`, in the form of the owner that already exists. Browser work nobody awaits is a task (k.task). A mark has no ctx, and a listener runs with no scope, so `task(ctx, work)` cannot be called there. `out.task(work)` starts a task the `Host` element's scope owns, from any callback. A rejection or a failed `Result` goes to the nearest `Boundary`, whose fallback gets `data.at` the element's id, and with no `Boundary` to the ctx, as a task's does. This adds no second owner: it is the task, reached through the handle a mark has. Raw `addEventListener` stays the one way to listen in a mark, and the listener is never `async`.

For each persona. A2 and the agent: the listener's refusal names `out.task`, and in a `mount` the fix writes it with the parameter's own name. L2 and L3: every awaiting step in a mark has one form, with no `unsafe/`. A7: a red test names the element by `data.at`. F1: the member is additive, and a later `out.listen` could be built on it. A3: no file-level switch, no exemption.

The fixture's honest form. `mark()` gives `mount(node, _value, host)`; the body of `offsiteMark` becomes:

```ts
const go = doc.createElement('button')
go.id = 'a.offsite.go'
go.textContent = 'Go'
const out = doc.createElement('p')
out.id = 'a.offsite.out'
out.textContent = 'idle'
const reach = async (): Promise<void> => {
  const win = doc.defaultView
  if (win === null) return
  const r = await attempt(
    () => win.fetch(['https:/', 'example.org', 'x'].join('/')),
    (x) => (x instanceof TypeError ? keelError.unreachable.make({}) : undefined),
  )
  if (r.ok) out.textContent = 'reached'
  else if (r.error.code === 'keel.unreachable') out.textContent = 'failed'
}
go.addEventListener('click', () => host.task(reach), { signal: host.signal })
node.parentElement?.append(go, out)
```

The `pending` array, `settled` and the `data-settled` attribute go. The failure is read by its `code`, so no `Result` leaves `reach`. A throw `expect` does not claim rejects into the task and reaches the `Boundary`.

### 6. Messages
Each is one line within 89 characters (k.check), and each names what is accepted at that spot.

| Code | Form | Message | Fix |
| --- | --- | --- | --- |
| E1456 | a name with uses and no read | `promise stored, never awaited: await it, return it or give it to an owner` | none |
| E1456 | an exported name with no read in its file | `promise exported, never awaited here: export a function that returns it` | none |
| E1453 | the same of a `Result` | `Result exported, failure not read here: export a function that returns it` | none |
| E1456 | a parameter with no read | `promise parameter never awaited: await it or return it, or take only what is read` | none |
| E1453 | the same of a `Result` | `Result parameter not read: read its error or return it, or take only what is read` | none |
| E1456 | a promise given where the type keeps none | `promise given where its type is lost: await it, or type the parameter as a promise` | none |
| E1453 | a `Result` given where the type keeps none | `Result given where its type is lost: read its error, or type the parameter as a Result` | none |
| E1456 | an `async` function at a listener | `async listener drops its promise: use a Handler (JSX, on), or out.task in hostCode` | in a `hostCode` `mount`, below |
| E1456 | an `async` function at `Function` (a timer) | `async function given to a timer: await ctx.clock.after(ms, signal) in a task, or out.task` | none |
| E1456 | an `async` function dropped elsewhere | `async function given where its promise is dropped: await the calls, or take a Handler` | none |
| E1453 | a `Result` name with uses and no read | `Result's failure not read: return r, or use r.error` (unchanged text) | none |
| E1456 | a promise returned under a written return type that keeps none | `promise returned where its type is lost: await it, or type the return as a promise` | none |
| E1453 | the same of a `Result` | `Result returned where its type is lost: read its error, or type the return as a Result` | none |
| E1456 | a function that meets a function type with a promise parameter and declares none | `function takes a promise and declares no parameter: declare it, then await or return it` | none |
| E1453 | the same of a `Result` | `function takes a Result and declares no parameter: declare it, then read its error` | none |
| E1456 | a promise that initializes or is assigned to a name or property whose written type keeps none | `promise stored where its type is lost: await it, or type the name as a promise` | none |
| E1453 | the same of a `Result` | `Result stored where its type is lost: read its error, or type the name as a Result` | none |

No message names `task` for a listener or a timer callback: no scope runs in one, so `task(ctx, work)` there is E1203 (k.task Owners). The listener's names a `Handler` and, in host element code, `out.task`, which needs no scope. The timer's names the wait a task's work makes on the ctx clock.

Unchanged: `promise not awaited, returned or passed on` (a statement, a comma operand, a name with no use at all, a made value in a position that reads nothing), `promise tested, not awaited: const p = f(); if (p) await p` (a name only tested), `Result discarded: narrow on r.ok and handle r.error` (a statement, a name with no use at all).

The fix. For an `async` arrow function with a block body given to `addEventListener` inside the `mount` of a `hostCode` call whose third parameter is a name, the fix writes that name:

```
E1456 modules/m/mark.ts:7:35 async listener drops its promise: use a Handler (JSX, on), or out.task in hostCode
  fix: -    node.addEventListener('click', async () => { await save() })
       +    node.addEventListener('click', () => out.task(async () => { await save() }))
```

`keel explain E1456`, the whole row of `EXPLANATIONS.ts`:
- rule: `a floating promise, or an onError or error observer that reads nothing`
- why: `A statement or a tested promise: await it. A stored promise: await it, return it, or give it to a parameter typed as a promise. An async callback: a Handler, a task's work, or out.task in hostCode. A race loser: await it too. All but the race are early warnings.`
- fix: `save() -> await save()`
- see: `k.floating, k.stored, k.given`

`keel explain E1453`:
- rule: `Result discarded, unread, stored unread, lost, or returned where it is dropped`
- why: `A Result as a statement, read only by r.ok, stored unread, an unread parameter, or given to unknown: return r, or read r.error.`
- fix: the fence it has now.
- see: `k.failures, k.stored, k.given`

Both fit k.explain's 120 tokens: the E1456 row is 101 tokens, the E1453 row 117.

### 7. Why an author can predict it
Three questions decide every case, and each is answered on the page. Is this name a place: read its type. Is this use a read: find its position in the table of seven, and for a move, ask the same of the place it moves to. Does the function count: is it called, returned, exported, bound to a used name, or given to a function type.
 No answer depends on another file, on the order statements run in, or on what a callee does with what it was given. The one cross-function fact, that a callee reads its parameter, is judged in the callee's own file by the same three questions.

### 8. What stays not held
k.stored, k.given and k.failures list these. Each is the price of a rule with no flow analysis, and each has its reason.
- A carrier given to a kernel package or a plain npm package whose parameter is typed to keep it. Check does not read that code.
- A collection of carriers in a property of an object-typed parameter (`config.writes: Map<string, Promise<void>>`). A state object is handed to every function that needs one of its fields; a rule here would refuse each of them for a field it never touches. A `Result` in such a collection is in this case.
- An object other code made: a call's result that carried no argument on, a `new` given no carrier, and a `protected` or public field of an exported class. Its readers are in files this one cannot see.
- A `Result` in a store's state. A store is declared by a schema and read through selectors in other files; k.failures already lists a state write nothing renders.
- A place read once and stored into again: `await ps[0]` with three promises in `ps`, a `push` after the drain. Which element a read reaches is flow.
- A reader that is exported or given to a function type and never called.
- A parameter a function hands only to itself, or two functions only to each other.
- A carrier given to a function declared with no body in a file E1456 reads (`declare function sink(r: R): void`, an interface's method the file does not implement). No body is there to judge; what implements it is judged where it is written.
- A promise in a property of an object in a collection (`{ id: string; done: Promise<void> }[]`). Its rejection still reaches Run time, and a rule there would refuse a list of jobs read for another field. The `Result` form is held (D23).
- A carrier a getter makes (`get r() { return rr() }`). A property read is a use of what holds it, never a value made there.

Each takes a typed helper or a second file written for the purpose, but one: a reader that is exported and never called is one `export` from the fixture's form. A module's exports are other files' to call, and one file's verdict does not depend on them (D2, D5).

### 9. Buildable
`packages/check/src/internal/floatingPromises.ts` holds every piece. `holds` is Keeps with its property rule. The `candidates` pass is the place pass: it gains parameters and their promise or `Result` properties, class fields, object-literal names and names bound to a call that carried an argument on, drops the `exported` test, and replaces "any reference" with "a reference in a reading position". The least set is one fixed point over the file's places, with moves as edges; the reported places are those no move leads from, and each place of a cycle. The `stores` pass and its `STORES` list go, since a collection is a place by its type. `declaredAt` already reads a parameter's declared type; the argument rule reads the resolved signature's parameter type and, where the declared type names a type parameter of the signature, the result type. `judgeMethod` reads `handleEvent` through `listenerAt`. `dropsType` gains `Function`. `failuresNotRead.ts` takes the same reading positions in place of `readsAt` on the name. The used-function test is one fixed point over the file's functions, named and literal, by the type each is given to. Cost: one more type query per use of a place; no new program, no file the type pass does not already read.

## Alternatives
- Follow the carrier through the program (flow or escape analysis). It would close the three cases under "not held". An author could not say from the page whether code passes, a change in one file would change a diagnostic in another, and the type cache would need a key over reach. Rejected by D2.
- Count an exported place as read when any file reads it. It keeps `export const ready = start()` legal. A library would then pass inside an app that reads the export and fail alone, so one file would have two verdicts. Rejected: one file, one verdict.
- Judge a place by the deep type (any name whose type has a promise property). A name bound to a request scope or a config object that has an in-flight map would be refused for reading another field. Rejected: it refuses honest code.
- Keep the `push`, `set`, `add` list and add `.length`, `.size`, `typeof` to a list of non-reads (the finding's narrow close). It is cheap, and it leaves `ignore(p)`, the export, the closure and every method not on the list. Rejected: a list of names is the shape that was bypassed.
- Forbid storing a carrier at all. It refuses the cache of work in flight and the queue, which D10 keeps. Rejected.
- `out.listen(type, Handler)`, `out.emit` alone, a sentence alone: section 5.
- Let `task(ctx, work)` run in a mark by giving `mount` a ctx and an owner. A mark is outside code, opaque to the harness and replay; a ctx there would hand it every capability. Rejected.
- A fix that rewrites any dropped `async` callback to `task(ctx, …)`. Outside a `mount` no ctx or scope is known to be in reach, so the result might not compile (k.failures Fixes). Rejected; the message names the owners.

## Spec diff
Applied in this lane.
- New `spec/kernel/k.stored.md`: Keeps, Places, Reads, Least set, Used functions, Refusals, Exports, Not held, Rules, 14 Conformance clauses. Places says a `declare`d name is no place and a place never stored into is not reported (D14); Used functions counts a read in the function that declares its place or a used function inside it (D20); Refusals gives a field a name's messages (D18); clause 13's `cfg` case stores into `cfg.writes` before it reads the size (D14).
- New `spec/kernel/k.given.md`: Meeting a type, Lost, Parameters, Containers, Not held, Rules, 13 Conformance clauses. Lost names the messages of a return and of a name with a written type that keeps none (D16, D18) and the one E1456 of `void p` (D15); Parameters says a constructor's parameter property is no place (D20); Not held gives the store's state its shape (D17).
- New `spec/kernel/k.host-work.md`: Work, One way, Failures, Harness, 7 Conformance clauses.
- `k.floating`: rule 1 judges a comma operand but the last wherever written. Rule 2 points to k.stored and k.given. Rule 3 reads through a cast, adds a name's initializer, `Function` and the parameter of `setTimeout` or `setInterval` (D20), a `const`, `let` or `var` name's written `any` or `unknown`, and the `handleEvent` member, and carries three messages by where the function is given. The closing sentence names the kept type and the read place. New Owners paragraph, which says where `task` is E1203. Scope gains the `mount` fix, written with the parameter's own name. Clauses 1, 3, 7, 10 and 13 restated; clauses 17 to 20 added.
- `k.failures`: a carrier's definition names the failed half of a `Result` alone (D20). Sinks 4 is "given where the type it meets keeps it", says which parameters check then judges, and sends the rest to Not held. A stored carrier has reached no sink. Not held loses "a `Result` given to code that ignores it" and gains the cases of section 8. Rules name k.stored and k.given. Clauses 2 and 4 restated.
- `k.errors`: E1453's line names the stored and lost forms. Not held: "a `Result` kept in an array or property nothing reads" becomes the object other code made.
- `k.host-code`: `out` lists `task`. `k.task`: one sentence naming `out.task`.
- `spec/areas/state.md` gains k.stored and k.given, `spec/areas/ui.md` gains k.host-work, and rows of both that repeated their title are shortened so each area's listing stays within `spec.area`; `tooling/docs-owners.json` gives them to `@keel/cli` and `@keel/ui`.

One word, one extent. k.failures defines a carrier (a promise, a `Result`, an `error` event). k.stored and k.given define none: they say they judge two of those three.

`data.at`. k.host-work now says both halves: a `Boundary`'s fallback gets the element's id, as for a throw from `mount`; with no `Boundary`, or after `dispose`, the ctx gets `""`, as k.task says.

Owed with the build, because each describes what exists: `docs/GLOSSARY.md` `floating promise` becomes "a promise no code awaits, returns or gives where its type keeps it, a stored one whose outcome nothing reads among them, or an async function given where its promise is dropped; `keel check` refuses it (E1456, k.floating, k.stored)", and `task` gains "or `out.task(work)` in host element code (k.host-work)". Neither term is renamed.

## Conformance diff
For the `conformance-writer`. Every check case runs `check` from `@keel/check` with the type pass on, over files in module `m`, with `@keel/schema` resolved. A diagnostic's position is the first character of the token named; a place is reported at its name where it is declared. A project holding any diagnostic below makes `keel check` exit 1; a project holding none exits 0. No case here has a fix unless it says so. Files under `*.test.ts` are outside the rule, as today. Each clause is owed; the spec section holds its full text.

k.stored, new:
1. Six stores read through a non-read (an array, a `Set`, a `Map`, an object literal, a `Map` keyed by a promise, a `signal`): E1456 at the declared name, the stored message.
2. A `let` only tested: E1456, the tested message; never used: E1456, the statement message.
3. Five readers that are not used (`typeof` of the name, the name given to `unknown`, `typeof` of the literal, a property of an object nothing calls, a call only from its own body): E1456 at `ps` each.
4. Five readers that are used (called, bound to a called name, exported, given to a `Handler` parameter, a property called by name): none.
5. Cycles: `ps = ps.filter(alive)` at `ps`; `p = p` at `p`; `b = a` with `a = b` at each; a move to an unused `q`: E1456 at `q`, none at `p`.
6. Destructuring: `const { length } = ps`, `const [] = ps`, `for (const [k] of m)`: E1456 at `ps`, `ps`, `m`; a pattern that binds a place and awaits it: none.
7. Four `Result` stores: E1453 at the declared name, `Result's failure not read: return r, or use r.error`.
8. A `Result` array read through `every((r) => r.ok)` or `every((r) => r)`: E1453; by `for…of` with `return r`, by `map` returning `r.error`, or by `find` and a return: none.
9. The honest promise patterns (a batch, a `shift` drain, a `splice` drain, a pool with `Promise.race`, a busy guard): none.
10. The cache of work in flight: none.
11. An exported promise: E1456 at its name, the export message, whatever imports it; an exported `Result`: E1453, its export message; behind a function: none.
12. Fields: a `private` field with no reader, E1456 at the field; with a draining method, none; a `protected` field read by a subclass in the file, none; a `protected` field of an exported class with no reader, none.
13. A cast and an object literal: E1456 at `p`; `return cfg` none; `use(cfg.writes.size)` E1456 at `cfg`.
14. `await ps[0]` with two promises stored: none.

k.given, new:
1. Four promises given where the type is lost (`unknown`, an uncarried type parameter, `String`, a `Promise.all` given to `unknown`): E1456 at the argument, the lost message.
2. A `Result` given to `unknown`, and a promise of one pushed into `Promise<unknown>[]`: E1453 at the argument, its lost message; no E1456 in the second.
3. A return under `unknown`: E1456 at `save`; a parameter that is returned: none.
4. A collection parameter read through `size`: E1456 at the parameter, the parameter message; `add`: E1456 at `ps`, none at `p`, none at the call.
5. An object-typed parameter with a `Result` property: unread, E1453 at the parameter, its message, none at the call; read through `b.r.error`, or handed on whole to a typed parameter: none.
6. A component whose props hold a promise: unread, E1456 at `props`; given to a task's work: none; none at the attribute.
7. `unwrapOr`: E1453 at `r`.
8. A carried argument: `const x = box(save())` then `use(x)`, E1456 at `x`; then `await x.value`, none; `new Holder(save())` bound and awaited, none; bound and unused, E1456 at `h`.
9. A signal set, read by `get()` and awaited: none.
10. A collection property of a parameter, stored into or ignored: none.
11. A parameter handed only to its own function: none.
12. A made value in a position that reads nothing (`signal<…>(null).set(save())`, `[save()].length`): E1456 at `signal` and at `[`, the statement message.
13. `keel explain E1453`: names the stored `Result`, the lost type and the unread parameter with what to write, within the explain budget (120 tokens).

k.host-work, new, clauses 1 to 7: a rejecting task renders the Boundary fallback with `keel.unexpected` and `data.at` the element's id, and no `unhandledrejection`; a failed `Result` renders it with the error's code; `work` runs after a microtask; its signal is `out.signal`; nothing runs after `dispose`; a call in `mount` runs once; the check pair (no E1456 with `out.task`, one without). Clauses 1 to 6 need a real `mount`, so they run in a browser (k.e2e) or against `hostCode` driven directly with a `HostOut`; the harness never runs `code`.

k.floating, changed:
- Clause 1: `const p = save(); use(p)` and `use(save())` leave; `const p = save(); await p` and `await keep(save())` with `keep` typed `(p: Promise<void>) => Promise<void>` are none.
- Clause 3: the message is `async function given where its promise is dropped: await the calls, or take a Handler`. A fixture asserting the old text takes the message of its form: a listener's, a timer's or this one.
- Clause 7: `export const p = save()` leaves the "none" list (k.stored clause 11 holds it as one E1456).
- Clause 10: the store cases move to k.stored clause 1, where the position is the declared name and no longer the receiver in the call. `Object.assign(o, { a: save() })` as a statement is one E1456 at the call, since its result keeps the promise.
- Clause 13: `use(box(async () => {}))` becomes `return box(async () => {})`.
- Clause 17, new: seven dropped callbacks, one E1456 each at `async`: three at a listener with the listener's message, two timers with the timer's, two names with the general one.
- Clause 18, new: the comma operand in an arrow body, E1456 at `save`, the statement message, no fix.
- Clause 19, new: the `mount` fix and the fixed file clean; with the parameter named `host` the fix writes `host.task`; no fix without a third parameter.
- Clause 20, new: `keel explain E1456` names a `Handler`, a task's work and `out.task`, and what reads a stored promise.

k.failures, changed:
- Clause 2: `use(r)` becomes `keep(r)` with a `Result` parameter; `drop(r)` as the only use, `drop` taking `unknown`, is one E1453 at `r`.
- Clause 4: `drop(save())`, `hand(save())` and `String(save())` are one E1456 each at `save`, the lost-type message; `const h = new Holder(save())` then `await h.p` is none.

The two patterns of section 3 added with the build, owed:
- k.stored: `let chain = Promise.resolve()` with `chain = chain.then(() => save())`, twice, is one E1456 at `chain`; with `await chain` after them, none.
- k.stored: a module-level `const queue: (() => Promise<void>)[] = []` with an exported object whose `add` runs `queue.push(step)` and whose `async drain` runs `for (let step = queue.shift(); step !== undefined; step = queue.shift()) await step()` is none.
- k.given: `hub.delivering = prr()` with `hub` a parameter typed `{ delivering: Promise<unknown> | undefined }` is one E1453 at `prr`, the stored message; typed `Promise<Result<…>> | undefined`, none.
- std.channels: a save the storage watch reports reaches a stream after the deliveries reported before it, and a shared read that fails ends the streams holding the watch as a drop, with no `unhandledRejection`.

From the review of the build, owed; the clause holds the full text:
- k.failures 12: a collection of `Result`s given to a combinator and dropped, an array literal, a call returning an object with a `Result` property, each as a statement: E1453, the discarded message; the same collection bound and read: none; a tuple's pattern that leaves a `Result` member unbound: E1453 at `await`.
- k.failures 13: a field of a class that is not exported, stored into through an instance: E1453 at the field; a reader given by name: none; a named function that only returns its parameter, the call's result read through `.length`: E1453.
- k.failures 14: a bound `async` function given to a timer: E1456, the timer's message; the rest of a pattern that holds a `Result` property, given to `unknown`: E1453 at the rest's name.
- k.given 14: three functions that declare no parameter for a `Result` the type gives them: E1453 at the function, the undeclared message; a parameter typed by the function type, unread: E1453 at it; read: none; a function declared with no body: none.
- k.given 15: a default value: E1453 at the parameter; under `unknown`: E1453 at the value, the stored-where-lost message.
- k.given 16: four collections or objects holding a `Result` in a property, read through a size: E1453 at the name; read through the property: none; the promise form: none.
- k.given 17: an assignment to a place returned, and a field read by a pattern and awaited: none.
- std.channels-limits 5 to 8: a `committed` report of keys the stream does not follow reads nothing and ends nothing; 300 reports of a followed store give one `saved`; a publish answered before a save on another replica arrives before its `saved`; a failed read of a reported key ends the streams that take it as a drop.

The fixture `packages/testing/conformance/fixtures/e2e/extra-pages.ts`: `offsiteMark` takes the form in section 5, and `mark()` gives `mount` its third parameter. Its end-to-end assertions on `a.offsite.out` (`reached`, `failed`) hold as written; any assertion on `data-settled` goes.

## Cost to existing code
An estimate from `grep` over `packages/*/src`, `packages/*/unsafe`, `apps/` and `examples/`, test files excluded. `grep` sees text, not types, so these are candidates to read, not refusals. E1456 reads apps, examples and libraries (the `std-*` packages); a kernel package is listed for completeness.

| Form | Count | Where |
| --- | --- | --- |
| `setTimeout(async`, `setInterval(async` | 0 | |
| `async handleEvent(` | 0 | |
| `as () => void` on a function | 0 | |
| `: any = async`, `() => void = async` | 0 | |
| `(x(), undefined)` in an arrow body | 0 | |
| `addEventListener(…, async` | 0 | |
| A type naming a collection of promises | 16 lines | 11 names: std-postgres 2, std-channels 2, std-capacitor 1, std-db 1, std-jobs 1, std-sessions 1, testing 1, household 1, golden-2 1. 4 interface properties, no place: std-offline 2, server 1, store 1. 1 false match: cli |
| A parameter typed as a promise | 8 lines | router 2, testing 1, std-sessions 1, std-channels 1, std-capacitor 1, household 1; ctx 1 is a function type, no place |
| A parameter typed as a `Result` | 6 lines | household 2 (one under `test/`), std-postgres 1, compiler 1; router 1 and forms 1 are interface methods, no place |
| A `Result` array read through `some((r) => !r.ok)` | 1 | router (kernel; the array is also handed on) |
| An exported name typed `Promise<…>` | 0 | |

That leaves 22 places to read: 11 names and 11 parameters, 16 of them in `std-*` packages and apps that E1456 reads (std-postgres 3, std-channels 3, household 3 outside `test/`, std-capacitor 2, std-sessions 2, std-db 1, std-jobs 1, golden-2 1) and 6 in kernel packages and a test folder (router 2, testing 2, compiler 1, household's `test/` 1). I read the declaring lines and not the uses. By their names (`inFlight`, `running`, `hosts`, `opened`, `closing`, `reads`) the 11 collections are caches and sets of work in flight, the honest pattern of section 3, so how many of the 22 are refused is not known from `grep`. What `grep` cannot count at all: a carrier given to an `unknown` or `any` parameter (a log call, `String(p)`), and an exported `Result`. The review's amendments add two forms `grep` cannot count either: an object-typed parameter with a promise or `Result` property, a component's props among them, and a `Signal` of a carrier. The builder's first run of the rule over the tree gives the real number; the build plan puts that run first.


## Build plan
1. The reading positions and the place pass in `floatingPromises.ts`, behind the existing codes; run over the tree and list every new diagnostic before changing any code.
2. The argument rule (the lost type) and the `Result` side in `failuresNotRead.ts`.
3. k.floating 3: casts, `Function`, a name's type, `handleEvent`; the comma operand.
4. `out.task` in `@keel/ui` (`HostOut`, `hostCode`, the `Host` runtime), on the reactive package's task.
5. Messages, the `mount` fix, `EXPLANATIONS.ts`.
6. The sites step 1 listed, each rewritten to an honest form; none silenced.

Conformance comes before each step, from the spec text, by the `conformance-writer`.

## Docs and skills
With the build: the two glossary entries; `keel-errors` ("A promise is awaited, returned or owned by `task(ctx, work)`" gains the stored rule in one sentence and `out.task`); `keel-client` where it shows host element code; `docs/guide` wherever a mark listens.

## Codes
None new. E1453 and E1456 gain forms; seven messages are new, and the dropped callback's one message becomes three.

## Migration
None: nothing is released. The golden apps and examples are rewritten in step 6.

## Token impact
k.stored 3,095 tokens, k.given 3,084 and k.host-work 874, each a new section under 3,100. k.floating 2,432 to 3,096. k.failures 2,414 to 3,059. std.channels 3,080, std.channels-limits 1,798. k.errors 2,377 to 2,404. k.task 2,983 to 2,999. k.host-code 1,003 to 1,015. The `state` and `ui` area listings, as `pnpm spec <area>` prints them, stay under 500. `keel explain E1456` 101 tokens and E1453 117, under k.explain's 120. k.stored has 5 tokens of room, k.floating 4, k.given 16 and k.failures 41: a later clause goes to a new section.

## Open questions
The six of the first draft are settled as recommended: `out.task`; `Result` parameters judged; a size-only alias refused; an npm `any` parameter left not held; the `mount` fix kept; k.host-work split from k.host-code. Three remain from the review.
1. A promise or `Result` property of an object-typed parameter is a place (D4). A function that takes a whole `Job` to read `job.id`, where `Job` has `done: Promise<void>`, is refused and told to take what it reads. Recommendation: keep; it is the same rule as a direct parameter, and the review asked for the hole to be closed.
2. A collection property of such a parameter is not held (section 8), which leaves a `Result` case open by statement. Recommendation: accept it; closing it refuses every function handed a state object.
3. k.stored and k.floating sit within 31 and 4 tokens of the section budget.
 Recommendation: the builder adds no clause to either; a new one goes to k.given.

## For the operator
- The owner is `out.task`, a task, and there is no `out.listen`.
- Existing clauses that flip from "none" to one diagnostic: an argument given to `unknown` (k.failures clause 4) and an exported promise (k.floating clause 7). Both were holes in the table; neither loosens a guarantee.
- Honest code that is now refused and told what to write: a function that takes a promise, a `Result` or an object holding one and never reads it.
