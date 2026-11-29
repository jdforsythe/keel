# RFC 0261: stored is not handled

Status: draft. The decision to close the ways around E1453 and E1456 is the orchestrator's (the plan's D264); this RFC is the exact rule, for review. Adds k.stored (a stored promise or `Result`: places, what reads one, a lost type) and k.host-work (`out.task`). Amends k.floating (rules 1 to 3, Owners, Scope, Conformance), k.failures (Sinks 4, Not held, Rules, two clauses), k.errors (E1453's line, Not held), k.host-code (`out`), k.task (one sentence), the `state` and `ui` area maps, and two glossary entries (`floating promise`, `task`). No new code: E1453 and E1456 gain forms and messages. From `tasks/0963-to-p1/red-team-floating.md`.

Personas: A2 and its agent form (the listener that must await; reads every word of a refusal), A3 (a rule that holds without review), A7 (a red check names its cause), L2 and L3 (host element code that wraps an outside library), F1 (what a later change costs), L6 (a plain npm package's `any`).

## Decisions
- D1: stored is not handled. A promise or a `Result` put in a name, a collection or a property is read only where its outcome is read: awaited, its `error` read, returned, or given where the type it meets keeps it. `.length`, `.size`, `typeof`, a test and a bare mention read nothing.
- D2: the rule reads syntax and types in one file. It names places (what may hold a carrier), reading positions (what counts) and nothing else. No rule here follows what a run reaches.
- D3: a carrier goes only where the type it meets keeps it. Given to `unknown`, `any`, or a type parameter the call's result does not carry, it is refused at the argument: E1456 for a promise, E1453 for a `Result`. `Promise<unknown>` keeps a promise and loses its `Result`.
- D4: a parameter typed as a promise, a `Result` or a collection of them is a place, judged in its own function. That is what makes "given as an argument" a sink: the duty moves to the parameter, and check reads it there.
- D5: an export exempts nothing. An exported place is judged in its own file; a module keeps a carrier behind a function.
- D6: a read counts only in a function that is used. A function bound to a name that is never called, given, returned or exported holds no read.
- D7: k.floating 3 reads through a cast, reads `Function` (`setTimeout`, `setInterval`) as a type that drops, reads a name's written type (`const f: any = async …`), and names the `handleEvent` method. A comma operand but the last floats wherever it is written.
- D8: awaiting work in host element code has one owner, a task: `out.task(work)`. A raw listener there is never `async`; it calls `out.emit(e)` for the app or `out.task(work)` for the code's own work. No `out.listen`.
- D9: each refusal says what to write. E1456 at a dropped callback names the owners; in a `hostCode` `mount` it carries a fix.
- D10: no migration notes (nothing is released). The four honest patterns keep a form, shown below.

## Problem
RFC 0245 closed stored promises with one test: does anything read the name. The red team (`tasks/0963-to-p1/red-team-floating.md`) ran 20 forms that pass that test while the outcome is dropped. A read of `ps.length`, `s.size` or `typeof last` counts as a read of the promise. An argument counts as passed on whatever the parameter's type, so `ignore(save())` with `ignore = (_p: unknown) => {}` passes. An export counts as read elsewhere. A closure nobody calls counts as a reader.

For a promise each of these is an early warning missed: the run time still reports the rejection. For a `Result` it is a broken guarantee. `rs.push(rr())` with `rs` read through `rs.length` gives no E1453, and no run time ever reports a failed `Result`. k.failures says a form that carries a failure as a value is a hole in E1453 and is closed there.

Four smaller holes sit in k.floating 3. `{ async handleEvent() {} }` passes while `{ handleEvent: async () => {} }` is refused. `setTimeout(async …)` passes because its parameter is `Function`. `(async () => {}) as () => void` passes. `const f: any = async () => {}` passes.

The last finding is the one an agent meets. A raw `addEventListener` in a `hostCode` mark whose handler must await has no named owner: `on` is compiler-only, a `Handler` given to the DOM is still refused, and k.host-code is silent. The message says what is wrong and names nothing to write. A conformance fixture (`packages/testing/conformance/fixtures/e2e/extra-pages.ts:177-185`) shows what an agent then does: it pushes the promise into an array and reads the array through `typeof`.

## Proposal

### 1. Places and reads (k.stored)
A carrier is a promise, a `Result` or a promise of one (k.failures). Three definitions carry the rule.

Keeps. A type is direct when it is a promise or a `Result`, or an array, tuple, `Set`, `Map`, `WeakMap`, `WeakSet`, `Record` or index signature of a direct type, or a union with a direct member. A type keeps a carrier when it is direct or an object type (a default library's aside) with a property that keeps one. A function type, `any`, `unknown` and a type parameter keep none. A value that keeps a `Result` is kept only by a type that keeps a `Result`.

Places. A place is a name declared in a file E1456 reads: a `const`, `let` or `var` name, a destructured or `for…of` name, exported or not, whose declared type is direct or whose initializer or an assigned value is; a parameter whose written type is direct; a class field whose type is direct; and a name bound to an object literal that has a direct property. A property of an interface is no place, and neither is a name bound to an object other code made.

Reads. A use of a place is its name with the member reads, element reads and method calls after it, as far as the type still keeps a carrier (`ps`, `o.p`, `m.get(k)`, `ps.filter(f)`). The use reads the outcome in seven positions:

| # | Position | Example |
| --- | --- | --- |
| 1 | awaited | `await p`, `for await (const x of ps)` |
| 2 | a `Result` whose `error` is read | `if (!r.ok) show(r.error.code)` |
| 3 | returned, where a written return type keeps it | `return hit` |
| 4 | an argument, where the parameter's type keeps it | `Promise.all(ps)`, `inflight.set(key, p)` |
| 5 | kept in another place or literal, judged in turn | `const hit = inflight.get(key)` |
| 6 | the subject of `for…of` or a destructuring | `for (const p of ps) await p` |
| 7 | the receiver of a method given a function literal whose parameter has a read | `rs.map((r) => (r.ok ? null : r.error))` |

Every other position reads nothing. A place with no read is refused at its name. A carrier that is no use of a place (a call, a `new`) in a position that reads nothing is refused at the expression.

### 2. What happens at each boundary
| Boundary | Rule | Refused example | Code |
| --- | --- | --- | --- |
| Function parameter, at the call | The argument is passed on where the parameter's type keeps it. Where that type keeps it only through a type parameter of the function called, only when the call's result keeps a carrier; the result is then judged where it stands. | `ignore(save())`, `ignore: (_p: unknown) => void` | E1456 at `save` |
| Function parameter, in the function | A parameter whose written type is direct is a place. | `function count(running: Set<Promise<void>>) { return running.size }` | E1456 at `running` |
| Return | `return`, an arrow's expression body and `yield` read it, and the caller is judged. A written return type that keeps none loses it. | `function f(): unknown { return save() }` | E1456 at `save` |
| Export | Judged in its own file. A use in an importing file does not count. | `export const ready = save()` | E1456 at `ready` |
| Collection | A place by its type. A store's receiver, `.length` and `.size` read nothing. An element taken (`m.get(k)`, `ps.shift()`, `for…of`) is judged in turn. | `ps.push(save()); use(ps.length)` | E1456 at `ps` |
| Field | A class field of direct type is a place, read by `this.<name>` in its class. A name bound to an object literal with a direct property is a place, read through `o.p` or by handing `o` on. | `o.p = save(); use(o)` | E1456 at `o` |
| Object from other code | A carrier stored through a parameter, or in an object a call returned, was given to that code. | none: `box.ps.push(save())` with `box` a parameter | not held |
| Closure | A read inside a function bound to a name counts only when that name is called, given, returned or exported. | `const settled = async () => { await Promise.all(ps) }` with only `typeof settled` | E1456 at `ps` |
| Cast | Under `as`, `satisfies`, a type assertion or `!` an expression is read by its operand's type. | `const p = save() as unknown; use(p)` | E1456 at `p` |
| Callback given to a host API | k.floating 3: a function returning a promise, where the type it meets drops it. `Function` drops. An object literal's `handleEvent`, property or method, meets the listener type. | `setTimeout(async () => {}, 0)`, `{ async handleEvent() {} }` | E1456 at `async` |

### 3. The honest patterns, each passing
Batching, then awaiting. `Promise.all` takes the array through a type parameter and its result is a promise, which is awaited.

```ts
const ps = orders.map((o) => save(o))
await Promise.all(ps)
```

A batch of `Result`s. The name is read by `for…of`, and each element by its `return`.

```ts
const rs = await Promise.all(orders.map((o) => load(o)))
for (const r of rs) if (!r.ok) return r
```

A queue drained later. `queue.splice(0)` still keeps the promises and is given to `Promise.all`; both methods sit in an exported object, so they count.

```ts
// modules/uploads/uploads.ts
const queue: Promise<void>[] = []
export const uploads = {
  add(file: File) {
    queue.push(send(file))
  },
  async drain() {
    await Promise.all(queue.splice(0))
  },
}
```

A cache of work in flight. `inflight.get(key)` takes an element into `hit`, which is returned; `p` is given to `set`, whose parameter is `Promise<Row>`, and returned.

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

A returned promise the caller owns. Nothing changes: `return save()` is sink 2, and the call is judged where the caller wrote it. A promise a module starts once stays behind a function:

```ts
const started = start()
export const ready = () => started
```

### 4. The forms in the finding's table, each refused
`save` is `() => Promise<void>`, `rr` is `() => Result<…>`, `use` and `ignore` take `unknown`. Positions are the first character of the named token.

| Form | Now | At |
| --- | --- | --- |
| `ps.push(save())` in a listener, `settled` awaiting `Promise.all(ps)`, only `typeof settled` | E1456 | `ps`, at its declaration |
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

### 5. The raw listener: `out.task(work)` (k.host-work)
The red team offered three answers. I weighed each against the principles and the personas.

The listener calls `out.emit` and the work lives in the `Host`'s `onEvent`. This is what `customElement` already does, and it stays the one way an event reaches the app: logged, recorded, replayed (PRINCIPLES 6 and 10). It fails L3's fifth question. A mark wraps an outside library, and the awaiting work is often a call into that library: a script it loads, a method that returns a promise, a fetch only the outside code may make. The library's object lives in the mark's state, where `onEvent` cannot reach it. With `emit` alone that work has no form, and the author reaches for the array.

A new `out.listen(type, Handler)`. It owns a DOM listener and nothing else. An outside library's own callback (`map.on('click', …)`), a timer and an awaiting step in `mount` stay without an owner, so the wall moves one step. It is also a second listener API beside `on` and JSX, and `customElement`'s raw `addEventListener` would stay beside it: two ways to listen in a mark (PRINCIPLES 1).

A sentence in k.floating and no owner. It tells the author what is refused and leaves nothing to write.

Chosen: one member on `out`, in the form of the owner that already exists. Browser work nobody awaits is a task (k.task). A mark has no ctx, and a listener runs with no scope, so `task(ctx, work)` cannot be called there. `out.task(work)` starts a task the `Host` element's scope owns, from any callback. A rejection or a failed `Result` goes to the nearest `Boundary` with `data.at` the element's id, as a task's does. This adds no second owner: it is the task, reached through the handle a mark has. Raw `addEventListener` stays the one way to listen in a mark, and the listener is never `async`.

For each persona. A2 and the agent: the refusal names `out.task`, and in a `mount` the fix writes it. L2 and L3: every awaiting step in a mark has one form, with no `unsafe/`. A7: a red test names the element by `data.at`. F1: the member is additive, and a later `out.listen` could be built on it. A3: no file-level switch, no exemption.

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
Each is one line within 89 characters (`docs/OUTPUT.md`).

| Code | Form | Message | Fix |
| --- | --- | --- | --- |
| E1456 | a place with uses and no read | `promise stored, never awaited: await it, return it or give it to an owner` | none |
| E1456 | a promise given where the type keeps none | `promise given where its type is lost: await it, or type the parameter as a promise` | none |
| E1456 | a dropped callback (k.floating 3) | `async function given where its promise is dropped: use a Handler, task or out.task` | in a `hostCode` `mount`, below |
| E1453 | a `Result` place with uses and no read | `Result's failure not read: return r, or use r.error` (unchanged text) | none |
| E1453 | a `Result` given where the type keeps none | `Result given where its type is lost: read its error, or type the parameter as a Result` | none |

Unchanged: `promise not awaited, returned or passed on` (a statement, a comma operand, a name with no use at all), `promise tested, not awaited: const p = f(); if (p) await p` (a name only tested), `Result discarded: narrow on r.ok and handle r.error` (a statement, a name with no use at all).

The fix. For an `async` arrow function with a block body given to `addEventListener` inside the `mount` of a `hostCode` call whose third parameter is a name:

```
E1456 modules/m/mark.ts:7:35 async function given where its promise is dropped: use a Handler, task or out.task
  fix: -    node.addEventListener('click', async () => { await save() })
       +    node.addEventListener('click', () => out.task(async () => { await save() }))
```

`keel explain E1456`, the whole row of `EXPLANATIONS.ts`:
- rule: `a floating promise, or an onError or error observer that reads nothing`
- why: `A statement or a tested promise: await it. A stored promise (.length, .size and typeof read nothing): await it, return it, or give it to a parameter typed as a promise. An async callback whose type drops its promise (a DOM listener, a timer, forEach): give the work to a Handler (JSX, on), task(ctx, work), or in host element code out.task(work); out.emit(e) hands the event to the app. A race loser: await it too. An onError or 'error' observer: read its event. All but the race are early warnings: the run time reports the rejection too.`
- fix: `save() -> await save(); el.addEventListener('click', async () => { await save() }) -> el.addEventListener('click', () => out.task(async () => { await save() }))`
- see: `k.floating, k.stored`

`keel explain E1453`:
- rule: `Result discarded, unread, stored unread, or returned where it is dropped`
- why: `A Result as a statement, unread, its failure unread (if (!r.ok) return), stored where nothing reads its error (an array read through .length), given to a parameter typed unknown, or returned where a callback drops it: return r, read r.error, or give r to a parameter typed as a Result.`
- fix: the fence it has now.
- see: `k.failures, k.stored`

Both stay within the 300-token explain budget: the E1456 row is about 220 tokens, the E1453 row about 150.

### 7. Why an author can predict it
Three questions decide every case, and each is answered on the page. Is this name a place: read its type. Is this use a read: find its position in the table of seven. Does the function count: is its name called, given, returned or exported. No answer depends on another file, on the order statements run in, or on what a callee does with what it was given. The one cross-function fact, that a callee reads its parameter, is judged in the callee's own file by the same three questions.

### 8. What stays not held
k.failures Not held lists these, and they are the price of a rule with no flow analysis.
- A carrier given to code typed to keep it that never reads it, where check does not read that code (a kernel package, a plain npm package).
- A carrier stored in an object other code made: through a parameter, or in an object a call returned. An object place is judged only where the literal is written.
- A function that reads a place and is exported or handed on, and that nothing ever calls.

Each takes a typed helper written for the purpose. None is the first thing an agent reaches for, which is what the 20 forms were.

### 9. Buildable
`packages/check/src/internal/floatingPromises.ts` holds every piece. `holds` is Keeps with its property rule. The `candidates` pass is the place pass: it gains parameters, class fields and object-literal names, drops the `exported` test, and replaces "any reference" with "a reference in a reading position". The `stores` pass and its `STORES` list go, since a collection is a place by its type. `declaredAt` already reads a parameter's declared type; the argument rule reads the resolved signature's parameter type and, where the declared type names a type parameter of the signature, the result type. `judgeMethod` reads `handleEvent` through `listenerAt`. `dropsType` gains `Function`. `failuresNotRead.ts` takes the same reading positions in place of `readsAt` on the name. The used-function test is one fixed point over the file's function names. Cost: one more type query per use of a place; no new program, no file the type pass does not already read.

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
- New `spec/kernel/k.stored.md`: Keeps, Places, Reads, Used functions, Refusals, Exports, Rules, 14 Conformance clauses. Status `proposed`.
- New `spec/kernel/k.host-work.md`: Work, One way, Failures, Harness, 7 Conformance clauses. Status `proposed`.
- `k.floating`: rule 1 judges a comma operand but the last wherever written. Rule 2 points to k.stored. Rule 3 reads through a cast, adds a name's initializer, `Function`, a name's written `any` or `unknown`, and the `handleEvent` member, and carries the new message. The closing sentence names the kept type and the read place. New Owners paragraph. Scope gains the `mount` fix. Clauses 1, 3, 7, 10 and 13 restated; clauses 17 to 20 added.
- `k.failures`: Sinks 4 is "given where the parameter's type keeps it", with the parameter a place. A stored carrier has reached no sink. Not held loses "a `Result` given to code that ignores it" and gains the three cases of section 8. Rules name k.stored. Clauses 2 and 4 restated.
- `k.errors`: E1453's line names the stored and lost forms. Not held: "a `Result` kept in an array or property nothing reads" becomes the object other code made.
- `k.host-code`: `out` lists `task`. `k.task`: one sentence naming `out.task`.
- `spec/areas/state.md` gains k.stored, `spec/areas/ui.md` gains k.host-work; `tooling/docs-owners.json` gives them to `@keel/cli` and `@keel/ui`.

Owed with the build, because each describes what exists: `docs/GLOSSARY.md` `floating promise` becomes "a promise no code awaits, returns or gives where its type keeps it, a stored one whose outcome nothing reads among them, or an async function given where its promise is dropped; `keel check` refuses it (E1456, k.floating, k.stored)", and `task` gains "or `out.task(work)` in host element code (k.host-work)". Neither term is renamed.

## Conformance diff
For the `conformance-writer`. Every check case runs `check` from `@keel/check` with the type pass on, over files in module `m`, with `@keel/schema` resolved. A diagnostic's position is the first character of the token named. A project holding any diagnostic below makes `keel check` exit 1; a project holding none exits 0. No case here has a fix unless it says so. Files under `*.test.ts` are outside the rule, as today.

k.stored, new, clauses 1 to 14 as the section lists them:
1. Five stores read through a non-read: E1456 at the declared name, the stored message.
2. A `let` only tested: E1456, the tested message; never used: E1456, the statement message.
3. A reader nobody calls: E1456 at `ps`; called or exported: none.
4. The lost type: E1456 at the argument for `ignore(save())`, `ignore(Promise.all([save()]))` and `String(save())`; E1456 at the parameter `ps` of `add`; none at a call of `add` whose array is awaited.
5. Four `Result` stores: E1453 at the declared name, `Result's failure not read: return r, or use r.error`.
6. The lost `Result`: E1453 at the argument, for `unknown` and for `Promise<unknown>[]`; no E1456 in the second.
7. A `Result` array read through `every((r) => r.ok)`: E1453; read by `for…of` with `return r`, by `map` returning `r.error`, or by `find` and a return: none.
8. The honest promise patterns: none.
9. The cache of work in flight: none.
10. An exported promise: E1456 at its name, the statement message, whatever imports it; behind a function: none.
11. A parameter and a class field: E1456 at each; a class with a draining method: none.
12. A cast and an object literal: E1456 at `p`; `return cfg` none; `use(cfg.writes.size)` E1456 at `cfg`.
13. A store through a parameter: none.
14. `keel explain E1453`: names the stored `Result` and the lost type with what to write, within 300 tokens.

k.host-work, new, clauses 1 to 7: a rejecting task renders the Boundary fallback with `keel.unexpected` and `data.at`, and no `unhandledrejection`; a failed `Result` renders it with the error's code; `work` runs after a microtask; its signal is `out.signal`; nothing runs after `dispose`; a call in `mount` runs once; the check pair (no E1456 with `out.task`, one without). Clauses 1 to 6 need a real `mount`, so they run in a browser (k.e2e) or against `hostCode` driven directly with a `HostOut`; the harness never runs `code`.

k.floating, changed:
- Clause 1: `const p = save(); use(p)` and `use(save())` leave; `const p = save(); await p` and `await keep(save())` with `keep` typed `(p: Promise<void>) => Promise<void>` are none.
- Clause 3: the message is `async function given where its promise is dropped: use a Handler, task or out.task`. Every other fixture asserting the old text takes the new one.
- Clause 7: `export const p = save()` leaves the "none" list (k.stored clause 10 holds it as one E1456).
- Clause 10: the store cases move to k.stored clause 1, where the position is the declared name and no longer the receiver in the call. `Object.assign(o, { a: save() })` as a statement is one E1456 at the call, since its result keeps the promise.
- Clause 13: `use(box(async () => {}))` becomes `return box(async () => {})`.
- Clause 17, new: seven dropped callbacks, one E1456 each at `async`, the new message.
- Clause 18, new: the comma operand in an arrow body, E1456 at `save`, the statement message, no fix.
- Clause 19, new: the `mount` fix and the fixed file clean; no fix without a third parameter.
- Clause 20, new: `keel explain E1456` names the three owners and what reads a stored promise.

k.failures, changed:
- Clause 2: `use(r)` becomes `keep(r)` with a `Result` parameter; `drop(r)` as the only use, `drop` taking `unknown`, is one E1453 at `r`.
- Clause 4: `drop(save())`, `hand(save())` and `String(save())` are one E1456 each at `save`, the lost-type message; `const h = new Holder(save())` then `await h.p` is none.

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

That leaves 22 places to read: 11 names and 11 parameters, 16 of them in `std-*` packages and apps that E1456 reads (std-postgres 3, std-channels 3, household 3 outside `test/`, std-capacitor 2, std-sessions 2, std-db 1, std-jobs 1, golden-2 1) and 6 in kernel packages and a test folder (router 2, testing 2, compiler 1, household's `test/` 1). I read the declaring lines and not the uses. By their names (`inFlight`, `running`, `hosts`, `opened`, `closing`, `reads`) the 11 collections are caches and sets of work in flight, the honest pattern of section 3, so how many of the 22 are refused is not known from `grep`. What `grep` cannot count at all: a carrier given to an `unknown` or `any` parameter (a log call, `String(p)`), and an exported `Result`. The builder's first run of the rule over the tree gives the real number; the build plan puts that run first.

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
None new. E1453 and E1456 gain forms; three messages are new and one changes.

## Migration
None: nothing is released. The golden apps and examples are rewritten in step 6.

## Token impact
k.stored 2,506 tokens and k.host-work 813, each a new section under 3,100. k.floating 2,432 to 2,862. k.failures 2,414 to 2,588. k.errors 2,377 to 2,401. k.task 2,983 to 2,999. k.host-code 1,003 to 1,015. The `state` area map 323 to 343, `ui` 329 to 347, each under 500. `keel explain E1456` about 220 tokens and E1453 about 150, under 300.

## Open questions
1. `out.task` or `out.listen`. The finding names `out.listen`; I chose `out.task` because the task is the owner that exists and it covers a timer, an outside library's callback and `mount` as well as a listener. Recommendation: `out.task`. If the operator wants `out.listen`, section 5 and k.host-work change and nothing else does.
2. A `Result` parameter is now judged (D4), where k.failures said a parameter is given to other code. A helper such as `unwrapOr(r, d)` that reads only `r.ok` is refused in a project or a library. Recommendation: keep it; such a helper is a form that discards a failure. The cost table counts 4 candidates with a body.
3. A name that aliases a collection held elsewhere and reads only its size (`const { running } = state; if (running.size > 3) …`) is refused, while `state.running.size` is not. Recommendation: accept it; the remedy is to drop the alias, and a rule that asks where the collection came from is flow analysis.
4. An `async` function given to a plain npm package's `any` parameter still passes (L6: the app cannot change that type). Recommendation: leave it under Not held; `Function` is closed because the DOM's timers are in every app.
5. The fix in a `mount`. It is the only E1456 fix beside `await`. Recommendation: keep it, since PRINCIPLES 5 asks for a fix where one exists and this one is the agent's exact next edit; drop it if the fix chain (k.fixes) cannot carry a clause for it in this lane.
6. k.host-code is `conformance-covered` and now names `task` in `out`'s shape before the build. I put the behavior in a new section, k.host-work, with status `proposed`, so no covered section claims it. Recommendation: keep the split.

## For the operator
- One decision departs from the finding's list: the owner is `out.task`, a task, and there is no `out.listen` (open question 1).
- Two existing conformance clauses flip from "none" to "one E1456": an argument given to `unknown` (k.failures clause 4) and an exported promise (k.floating clause 7). Both were holes in the table; neither loosens a guarantee.
