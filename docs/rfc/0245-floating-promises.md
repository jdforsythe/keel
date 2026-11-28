# RFC 0245: a floating promise is refused at check; an unawaited rejection no longer stops the server

Status: accepted (ADR-0268), accepted by the orchestrator on 2026-11-26, to be confirmed by the operator. Amends ADR-0160 C5. Amends k.errors (Floating promises, Rules, Conformance; floating promises move to the new k.failures), k.reactive (Tasks move to the new k.task), k.ctx (Observers, Reports), k.sim (net), k.deploy (Build, Deploy files, Process, Health, Rules, Conformance), k.leave (Process moves to k.deploy), k.server (Log, Conformance) and the map. New codes E1456, E1594, E1259 and E1609; new sections k.failures, k.task and k.floating; the root restated in layers (D25 to D36), which also amends k.runtime, k.cli and k.sim. Merges with or after RFC 0242. Two glossary terms: floating promise, unhealthy. From the A2 end-user review (`tasks/p1/end-user-review.md`).

## Decisions
- D1: E1456, an error in `keel check`'s type pass: a promise that is an expression statement's value (`void` included), or an async function given where the type it meets drops its promise. It reads app code, `unsafe/` lifted ranges and installed Keel libraries. Fix: `await` in an `async` body.
- D2: Keel has no fire-and-forget. Work that outlives its caller is a job (`enqueue`) or a runner on the server, a `resource` in a component, a returned promise in a handler.
- D3: in production an `unhandledRejection` writes E1577 and the process keeps serving. An `uncaughtException` keeps today's drain and exit 1.
- D4: the 100th rejection since start writes E1594 and marks the instance unhealthy until it exits; nothing exits on a rejection, and nothing is configurable.
- D5: `server.mjs` answers `/__keel/health`, 200 or 503. The generated Dockerfile probes it; the generated compose file restarts a service that exits.
- D6: a component's server-render throw logs one `keel.unexpected` `diag` `render <id> threw: <text>`, scrubbed and cut as a loader's.
- D7: in the browser, work that outlives the call that started it is a **task**: `task(ctx, work)` in `@keel/reactive`. The running scope owns it; disposing the scope aborts the `AbortSignal` the work receives; a rejection goes where the scope's errors go (an `onError`, a Boundary, else the ctx's `error` report). `resource` stays the owner of a value.
- D8: a callback the kernel owns is typed `Handler<A>`, `((...a: A) => void) | ((...a: A) => Promise<void>)`, from `@keel/runtime-dom`. A component library types its callback props `Handler` and returns their result to the kernel handler; `onKey` returns `boolean | Promise<void>`.
- D9: E1456 for a library's `=> void` callback is at the app's `async` argument; a library dropping a `Handler`'s result is E1456 in the library. No diagnostic at a declaration.
- D10: a task is browser work. On a server it does not exist: E1209 in `keel check` at a `task` call in server-only code, and E1209 thrown at run time on a server outside a document render.
- D11: an error with no `onError` or Boundary goes to the ctx's `error` event; when no observer takes it, it also goes to `reportError`, or `console.error` where that is missing. No error the kernel takes in a browser ends unseen.
- D12: E1456 also covers promise arrays, unread promise bindings, `await` operands' comma operands, method shorthand, listener unions, and a project's `() => unknown` parameter. The fix is offered only where it awaits the promise itself. A rejection handler counts only when it has a function type, and it is E1452's catch to judge.

- D13 (last review): one principle, k.failures' first sentence: a failure is either handled by code that reads it or reaches an owner that reports it; no form discards one. Floating promises leave k.errors for a new section, k.failures, and Tasks leave k.reactive for k.task: both sections were at the 3,100-token section budget. The map takes the two rows, at 1,658 of 1,660.
- D14: a `Handler` that returns a failed `Result` (or a promise of one) reaches its Boundary as a throw would: `keel.unexpected`, the error's `code` as the message, the handler's `data.at`; `ok` renders nothing. Refusing it with E1453 would teach an A2 author that `() => attempt(save, expect)` is wrong for no reason they can see. It would also send an agent told to make check pass to `() => { void attempt(save, expect) }`, which hides the failure. Reporting it makes the shortest passing form the visible one, with no new concept. Where the type a callback meets drops its return, a returned `Result` is E1453.
- D15: E1452's message is RFC 0242's, `catch in app code: cleanup is try/finally, an expected failure is attempt(fn, expect)`, and E1453's is `Result discarded: narrow on r.ok and handle r.error`. The first fix each names keeps the failure seen.
- D16: "reads" is defined once (k.failures Reading): the parameter is used as a call's argument or callee, returned, thrown, or assigned somewhere that is itself read. A scope's `onError` that does not read its error is E1456. Rejection handlers, `Promise.allSettled` and `Promise.any` are catches, so they belong to RFC 0242. Its E1452 (D4: no `unsafe` lift; D15: `.then(f, g)`, `allSettled`, `any`) refuses them wherever E1456 reads, so E1456 holds no rule for them.
- D17: E1456 also covers:
  - a promise stored in a collection or object that nothing reads (`push`, `unshift`, `splice`, `Map.set`, `Set.add` and `Object.assign` judge their receiver or target as a binding);
  - array and object literal statements;
  - the operand of `!`, `typeof` and `void`;
  - a binding judged by its initializer's type, whatever its declared type;
  - an async function as an array element;
  - an async function assigned to an `on…` DOM property;
  - a project's type-parameter return, which counts as `unknown` does;
  - `Promise.race` operands that can reject and that nothing else awaits.
  Nothing on the list is left to run time.
- D18: `observe(ctx, kinds, fn)`, where `kinds` is a non-empty kind array or `'*'`, and `fn` is typed by the kinds. Only an observer that names `'error'` takes errors. `'*'` receives every event and takes none, so observing one kind never moves another. On any ctx but a client ctx, an error that no error-taking observer receives goes to `console.error` as one line. std-offline's `drain` observes `['net']` and std.sessions' monitor `['save']`; its recorder observes `'*'`, so a page with a recorder still reaches the platform's report.
- D19: no task runs outside a page in a browser. Every process that evaluates app code without a page marks itself before any app module evaluates: the server entries, dev's server entry, and the `keel` CLI before it loads app code. A marked process throws E1209 at `task` and never calls `work`. A command exits 1 with one E1209 record and no stack, and a server's startup prints the record and exits 1. The browser bundle carries the code only, and the message is added where a server, build or check reports it. RFC 0251 (lane-r-boundary, k.machine) moves check's and build's evaluations into a sandboxed evaluator. Its child process marks itself at start and returns the E1209 record as it returns E1179, so the rule names the evaluation, not the process, and holds in both worlds.
- D20: "runs as the module evaluates" is a call-graph rule (k.task At evaluation): top level, static blocks and fields, top-level `await`, IIFEs, function arguments, same-file declarations called, `new`-ed or read through a getter, default parameters, and imports followed to any depth through static value imports. A call check cannot resolve to one declaration is left to the run-time refusal. E1209 at check covers every deployable's `routes.ts`, a `client` one's included, since a client build evaluates it. Page-life work starts in the client entry.
- D21: no owner across `await`. A browser has no async context to carry one (RFC 0242 D11), and a guess would attach work to a scope the author did not mean. E1203's message names the fix: `const o = owner()` before the first `await`, then `o.run(() => task(ctx, work))`. RFC 0242 builds the check form, E1203 at a call after an `await`. This RFC builds the message for `task`.
- D22: on dispose the kernel aborts `signal`, drops the resolved value, reports per D23, and leaves later writes to disposed nodes. It cannot stop running code. No check rule requires reading `signal`: work that awaits something taking no signal (`await save()`) is correct, and a rule refusing it would push authors to a line that means nothing (`signal.throwIfAborted()`). The docs say what holds: after its owner stops, a task's results are dropped and its signal is aborted; work that should stop early reads the signal.
- D23: cancellation is a rejection, after the abort, whose reason is `signal.reason` or an error whose `cause` chain (8 deep) reaches it. Any other error after the abort is reported. Counting every error after the abort as cancellation would discard real failures, against D13.
- D24:
  - The sim net honours a request's `signal`.
  - A task runs once after `resume` claims its island.
  - No task test waits real time.
  - The E1209 and E1456 explain texts name the new forms.
- D25 (third review; the root restated): the guarantee is three layers, and k.failures is written as them. (a) Check follows each carrier (a promise, a `Result`, an `error` event) to one of four sinks: taken, returned, given to an owner, given to other code. (b) The run time reports every rejection no code handled, on each platform. (c) What neither holds is listed in the spec.
- D26: a carrier given to other code is a sink, whatever the parameter's type. `drop(save())` passes check on purpose: the rejection still reaches layer (b). No list of allowed callees, and no way for a library to declare that it takes a promise, because none is needed.
- D27: one rule, k.failures Taking a failure: code that takes a failure out of its carrier reads it or is refused. It covers a `Result`'s failed branch (E1453), a scope's `onError` and an `'error'` observer (E1456). A `catch`, a rejection handler, `allSettled` and `any` are refused whole by RFC 0242's E1452.
- D28: Reading is defined once, for a failure, not a carrier. It adds one way to read: a `KeelError`'s `code` compared with a literal or switched on.
- D29: no fix writes an unread failure or code that does not compile. The fixes of E1451 and E1452 are RFC 0242's (k.fixes): this RFC offers no `catch` fix of its own and writes no one-argument `attempt`.
- D30: an owner reports a failed `Result` it is given: a task's resolved value as a `Handler`'s return (D14).
- D31: an observer's throw is reported to the platform, never dropped, and never as an event. One that throws on an `error` event has not taken it.
- D32: island-ness is by construction. During a server render each `effect` and `task` call records page work on its route level, so the level is an island whatever the component's root is. A level with page work and no element is E1259. `keel build`'s summary counts the component files with page work.
- D33: on a page, `mount` and `resume` hand each `unhandledrejection` to their ctx's observers and leave the browser's own report alone. A `keel` command that evaluates app code turns one into an E1577 record and exit 1.
- D34: after its signal aborted, a task's rejection named `AbortError` is the cancellation, as `signal.reason` is.
- D35: the process mark is the realm's one; each `createApp` adds its request context and removes it on `close()`.
- D36: the simulation is the entry `@keel/ctx/sim`, installed by evaluating it; `@keel/ctx` imports none of it. `createCtx` with mode `sim` and no entry throws E1609. `keel dev` reports a module that does not parse as one E1000 record and prints nothing of the bundler's error.
- D37 (with the main line): a render throw's record is k.serverlog's, `render <id> threw: ` then the thrown value's form, its text only in a second record under dev or the `KEEL_LOG_THROWN` window. D6's scrubbed text gives way: one record form for every thrown value.
- D38: E1577's message is k.serverlog's, `uncaught <exception|rejection> in work of route <id>: ` then the form. Process lives in k.deploy with that form; k.deploy's and k.cli's clauses quote the message's start.
- D39: the production entry's startup catch hands an E1209 refusal (in the thrown value or its `cause` chain) to `markServer`'s one record and any other throw to `startFailed` (k.deploy Refusals at start).
- D40: k.deploy and k.cli read `implemented` while this RFC's clauses wait for their rungs; the ledger raises them.
- D41 (build): E1453's failure rule judges bindings and patterns, not parameters: a `Result` handed to a function is sink 4 for its caller (D26), judged no further.
- D42: the simulation's slot is the realm's, keyed by the global object, so every copy of `@keel/ctx` reads it. `keelConfig` evaluates `@keel/ctx/sim` before each package test file, as `keel test`'s setup does in an app; `@keel/ctx`'s own config runs `sim-entry.test.ts` in a project without it.
- D43: a kernel package's own bindings (`text`, `cond`, `list`, `match`, a part's state, a form's) use `kernelEffect` and are no page work; the compiler's `data-k` marks what they need. Only app and library `effect` and `task` calls record page work.
- D44: E1259 at check judges each component a `manifest(` call binds by name whose own body calls `effect` or `task` and whose every `return` gives no element: `null`, `undefined`, a primitive literal, or none.
- D45: a request's E1209 refusal is logged with its fixed text, the one thrown value whose text holds no value of the request.
- D46: a command's stray E1577 is located at the rejection's top app frame; `keel build`'s `pageWork` counts the files that import `effect` or `task` from `@keel/reactive` and call them.
- D47 (build): D15's E1452 message is the `try`/`catch` form's. `.catch()`, `.then(f, g)`, `Promise.allSettled` and `Promise.any` keep k.errors Rules' own message, `<form> in app code: await it; an expected failure is attempt(fn, expect)`, as `keel check` prints: it names the form found and the fix that fits a promise. k.failures' messages clause says so.
## Problem
In the A2 review, a library's server-render code left a rejected promise nobody awaited. The built server logged E1577 and exited after one GET.

What the tree does today, as the builder's tests in `packages/server/test/requestRejections*.ts` pin it:
- Every failure the server awaits fails only its request, and the next request answers 200. That covers a loader, an action, a guard, an API route, a live stream in flight, and a component's synchronous throw, whether thrown at once, after microtasks or after a timer.
- A rejection nobody awaits reaches the process's `unhandledRejection`. `onUncaught` (`packages/server/src/internal/onUncaught.ts`) writes one E1577 and calls `start`'s `stop(true)`. k.leave Process then requires the entry to stop listening, drain for up to 10,000 ms and exit 1. ADR-0160 C5 chose that on purpose: after an uncaught error the process's state is unknown.
- So one careless or hostile line in any package lets a visitor restart the server at will. A deployment needs a supervisor (ADR-0160, the keel-deploy skill), but the generated `deploy/compose.yaml` has no `restart:` and the Dockerfile has no `HEALTHCHECK`. An operator on one box who follows the build gets a server that stays down.
- `keel check` has no floating-promise rule. E1453 (`packages/check/src/internal/resultDiscards.ts`) reports a discarded `Result` or `Promise<Result>` statement and skips `void`. E1452 refuses `.catch()` in app code. `attempt` is the one sanctioned catch.
- A component's render throw in production answers 500 and logs the `req` line only. Loaders, actions and guards also log a `keel.unexpected` `diag` with scrubbed thrown text (k.server Log, k.privacy Server log).

## Proposal
### At check: E1456
The type pass already builds one `ts.Program` and one checker per `check()` (`packages/check/src/internal/typeCheck.ts`). It also reads each installed library's files as app code (`typeCheck.ts`, k.library In an app). E1456 joins E1453, E1108, E1758 and E1406 there.

A promise is an expression whose type is, or is a union holding, a type with a callable `then`. `Promise`, `PromiseLike` and a hand-written thenable count. `any` and `unknown` do not. A promise floats in two cases:
1. **As a statement.** It is the value of an expression statement, seen through parentheses, `void`, comma operands and the branches of `?:`, `&&`, `||` and `??`. This applies wherever E1453 does not report. `void` silences typescript-eslint's rule, but a voided promise still rejects into the process, so here it floats.
2. **As a dropped callback.** A function returning a promise is written as an argument, a JSX attribute or an object property where the type it meets is a function whose return type holds no promise and is not `any`, `unknown` or a type parameter. Examples are `forEach`, a `void` listener, or a library's `onDone: () => void`. `map`'s callback returns a type parameter, so `await Promise.all(xs.map(async …))` is clean.

A promise does not float when it is awaited, returned, passed as an argument, stored, or chained with `.then(f, g)` or `.catch(g)`. The chain's own result is judged again.

```ts
// modules/notes/save.server.ts
import { action } from '@keel/router'
import { ok } from '@keel/schema'
import { notes } from './notes.contract.ts'
import { Note } from './Note.schema.ts'
import { index } from './index.server.ts' // index(ctx, note): Promise<void>

export const save = action(notes, 'notes.save', { input: Note }, async (note, _args, ctx) => {
  index(ctx, note)        // E1456 promise not awaited, returned or passed on; fix: await index(ctx, note)
  await index(ctx, note)  // clean
  return ok(null)
})
```

Kernel callbacks the kernel awaits say so in their types: see Handlers below.

**Where work that is not awaited goes.** Keel has no fire-and-forget. Each kind of work has an owner:
- `enqueue` (std.jobs): an awaited `Result` that is durable, with retries and a `failed` record.
- A runner (k.topology Runners): a rejection is a `keel.unexpected` diag and a rerun after 1,000 ms.
- A task (below): browser work a scope owns.
- `resource` (k.reactive): a value; a rejection is its `error` state.
- A handler's returned promise: its Boundary owns it.

The fix diff inserts `await` only inside an `async` body. Elsewhere `keel explain E1456` names these owners.

**Cost.** E1456 needs no new program and no file the type pass does not already read. A statement costs one type query, shared with E1453's visit of the same node. A callback costs one resolved signature per call that passes a function. The checker caches signatures in node links while it builds diagnostics, so the extra time is a walk, not a second check. The type cache keys E1456 results like the others. With `types: false` there is no E1456, as with E1453. The builder measured `keel check` warm on `apps/household` at 2.5 to 2.8 s. k.check's "under 1 s warm" was already missed before E1456 existed, so this RFC claims no time budget. It claims only what the walk adds: one query per statement and one signature per call passing a function, inside the pass that already runs.

**How exact.** It is exact for what the types say. These are its blind spots, stated in the RFC and in `keel explain`:
- A promise typed `any` or `unknown`, for example from `JSON.parse` or an untyped JavaScript import.
- A promise stored in a binding that is read but never awaited, for example `const p = f(); log(p)`. A read counts as passing it on.
- A promise given to a function outside the files E1456 reads (a kernel package or a plain npm package) that drops it inside. Such a callee owns what it was given. A project's or a library's `() => unknown` parameter counts as dropping it (Closing the ways round).
- A function cast or widened to a `void` return before it is passed.
- A rejection made inside a plain npm package (persona L6): check reads only that package's `.d.ts`. The app's own call into it is judged by its types; its inner code is not.

The A2 case is a Keel library, whose files the app's check reads. So that review's library fails the app's `keel check` before it ships.

### In the browser: a task is owned by a scope
The repo sweep found long-lived client loops that no owner above fits: std-offline's `drain` and `flush`, std-live's re-reads, std-channels' read loop, std-tables' debounced navigation, and the apps that call `drain`. Each started with `void`. std-offline's `flush` loop also rethrows, so its error is lost today.

**Why `resource` is not that owner** (`packages/reactive/src/resource.ts`):
- It gives its fetcher no `AbortSignal`, so disposal cannot cancel work in flight; it only drops the late settlement.
- It reruns its fetcher whenever a signal the fetcher read changes, so a loop would start a second copy of itself.
- Its failure is `error` state, which only a `Match` reader shows (E1204). A loop that never settles is `loading` for ever, and its error reaches no Boundary and no report.

A resource is a value a render reads. A loop is work with a lifetime. That is two kinds, and each gets its own owner.

**`task`.** One kernel primitive, in `@keel/reactive` beside `resource`, following structured concurrency:
```ts
export function task(ctx: Ctx, work: (signal: AbortSignal) => Promise<unknown>): void
```
- **Owner.** It is called inside a scope; outside one it is E1203, as for every reactive primitive. The running scope owns it. `work` starts in a microtask, so a call in a render writes nothing in that commit. Until its first `await` it runs with the scope as `owner()`, so a library function it calls can register `onDispose` hooks on that scope.
- **Cancellation.** Disposing the scope aborts `signal` before the scope's hooks run, and nothing reads the settlement afterwards.
- **Errors.** A rejection before the abort goes where an effect's throw would: the nearest `onError` up the chain, a Boundary's included. If there is none, as in a module root made without one (RFC 0242), it is reported to `ctx` as `{ kind: 'error' }`, the event a Boundary's catch gives. That is the public route std.sessions and std.monitor already observe. No package needs a private reporter, and a third party builds the same loop with the same call. `ctx` is a parameter because a root has no Boundary to report through. `@keel/reactive` may import `@keel/ctx` (`tooling/deps.json`).
- **Server.** A task made while the server renders a document does not run.
- **Tests.** Under `simulate` a task's work is work in flight, tracked by async context as any other work, and named `task` in E1728 when a budget runs out. `run(ms)` drives a loop on `ctx.clock`. A test's end disposes its renders, which aborts their tasks.
- **Name.** "task" is not in the glossary and it renames nothing. A task returns no handle: its scope is the handle. A nested `scope` stops one task early, as std-channels does below.

**The eight sites, rewritten.**
1. `std-offline/src/drain.ts`: `drain` becomes `void`, and it starts its tasks in the caller's scope:
```ts
export function drain(ctx: Ctx, o: Outbox<object>, opts: { readonly owner: string }): void {
  const sc = owner()
  if (sc === undefined) return raise('E1203: drain() outside a scope')
  const c = configOf(o)
  sc.onDispose(observe(ctx, (e) => {
    if (e.kind === 'net' && e.online) sc.run(() => task(ctx, () => flush(ctx, c)))
  }))
  sc.onDispose(() => { const f = flowOf(c, ctx); f.ended = true; f.timer.abort() })
  task(ctx, async () => { await load(ctx, c); await own(ctx, c, opts.owner); await flush(ctx, c) })
}
```
2. `std-offline/src/internal/flush.ts:42`: the loop belongs to the outbox, not to the caller, because `send` calls `flush` from a handler. It runs in the outbox's root, a module root made where `outbox(…)` is declared. The loop settles every waiter before it rethrows, so an awaited `flush` never hangs, and the rethrow is reported to `ctx`:
```ts
c.root.run(() => task(ctx, (signal) => loop(ctx, c, signal)))
```
3. `std-live/src/live.ts:83` (and `:77`): `sc.run(() => task(ctx, read))` in place of `void read()` after the retry wait. `read` is `() => Promise<void>`, which fits `(signal) => Promise<unknown>`.
4. `std-live/src/live.ts:87`: the subscriber callback `(e) => { if (…) sc.run(() => task(ctx, read)) }`. The `alive` flag gives way to the task's signal.
5. `std-channels/src/subscribe.ts:98`: a nested scope per subscription, a child of the caller's. RFC 0242's E1208 refuses a root made after the module's top level, so `subscribe` outside a scope is E1203:
```ts
const own = scope(() => undefined)
const close = (): void => own.dispose()
own.run(() => task(ctx, run)) // run(signal): the read loop; a task already starts after the current tick
return { status: status.get, close }
```
6. `std-tables/src/TableSearch.component.ts:50`: inside the debounce, `at.run(() => task(ctx, () => navigate(props.href(withQuery(props.search, sent)), { replace: true })))`, `at` the component's scope. A failed navigation reaches the table's Boundary.
7. `std-capacitor/src/internal/capacitorNet.ts:64,69`: there is no scope here, because a `Net` is the request's own edge. The cleanups return their promises to the request that owns them:
```ts
const stop = async (): Promise<void> => {
  open = false
  await Promise.all(subs.map(async (s) => { await (await s).remove() }))
}
const quit = async (): Promise<void> => {
  if (open) await Promise.all([stop(), http.cancel({ id })])
}
```
The stream's `cancel: quit` and its `pull` return them, so the stream awaits them. Before the answer, `send` races the request against `signal` and awaits `quit()` when it aborts. The abort listener only errors the body. `ctx.net` cancels the body of a response whose signal aborts, so `cancel: quit` runs; the builder confirms that it does.
8. `apps/golden-1/modules/todos/AppShell.tsx:41` and `apps/household/modules/shopping/ShoppingList.tsx:48`: `drain(ctx, boardOutbox, { owner: '' })` and `drain(ctx, listOutbox, { owner: props.member })`, with no `void`.

**"Start draining the outbox when this page mounts"** is one line in the page's component:
```tsx
export default function Shopping(props: Infer<typeof Props>, ctx: Ctx) {
  drain(ctx, listOutbox, { owner: props.member }) // runs while the page is mounted; leaving the page aborts it
  return <ShoppingList member={props.member} />
}
```
A library that starts long-lived work exposes a `void` function that starts a task in the caller's scope, as `drain` does. The app never handles the promise.

### Handlers: a library's callbacks hand their promise to the kernel
`Handler<A = []>` is exported by `@keel/runtime-dom`, which is where `Boundary` and `Host` live and which `@keel/ui` and every component library already import:
```ts
export type Handler<A extends unknown[] = []> = ((...args: A) => void) | ((...args: A) => Promise<void>)
```
The literal `(...a: A) => void | Promise<void>` would refuse `() => seen.push(x)`, because a `number` body fits a `void` return only when `void` stands alone. The union of two function types takes both an expression body and an `async` one. E1456's callback case reads a union of function types as owned when any member returns a promise.

Every k.ui element's handler, `on`, `Part`'s handlers and `Host`'s `onEvent` take a `Handler`. That includes a slider's `onInput`, a `Handler<[number]>`, and a radio's `onChange`, a `Handler`.

**The dispute.** `packages/ui/conformance/roles-native-controls.test.ts:137-139` pins those two as exactly `=> void`. k.roles' text says only `onInput(value: number)`, with no return type, so the test pinned more than the spec. A radio's change and a slider's input are events the runtime dispatches, and their rejections already reach the Boundary like a click's. Two handler types for one kind of event would be two ways. The spec now names `Handler` in k.roles, and the conformance-writer rewrites those lines.

**`onKey`.** It returns `boolean | Promise<void>`. Whether a key is handled has to be known while the event dispatches, so that it can prevent the default. A promise counts as handled, and its rejection goes to the part's Boundary. A widget's activation key returns the app's `Handler` call (this, the `Handler` type and both handler forms were checked with `tsc --strict`):
```ts
onKey: (k) => {
  if (k.key !== 'Enter') return false
  return props.onSelect(active()) ?? true // void: handled at once; a promise: handled, the Boundary owns it
}
```

**The rule for a component library (L1).**
- A callback prop its code calls from a kernel handler is a `Handler`, and the library returns the call's result: `onClick: () => props.onSelect(k)`.
- `onClick: () => { props.onSelect(k) }` drops it, which is E1456 in the library's file. The app's check reads that file, so the app's author sees it too, relocated and without a fix.
- A library that keeps a `=> void` prop gets E1456 at the app's `async` argument. That is where a promise is dropped, and the explain text tells the library author to type the prop `Handler`.
- Check reports nothing at a declaration. A `=> void` prop is right for a callback that is synchronous by design, and only a call site shows that a promise met it.

std-headless (`Menu.onSelect`, `Listbox.onChange`, `Tabs.onChange`, `Combobox.onChange` and `onInput`, `Toaster.onDismiss`) and std-tables (`DataTable.onSelect`) move to `Handler` and return its result through `onKey` or `onClick`. Then golden-2 `CatalogPage:174,265,298` and household `ShoppingList:90` keep their `async` handlers with no `void`:
```tsx
<Menu id="recipes.locale" items={items} onSelect={(key) => navigate(recipes.href('recipes.show', { locale: key, recipeId: row.id }))} />
```

### Closing the ways round (review)
A reviewer who set out to break the built rule found eight holes.

**1. A task on a server.** `scope(() => task(ctx, async () => { await charge() }))` in a loader ran its work. Its rejection became a ctx `error` event that nothing on a server observes: no E1577, no count, and a scope that outlives the request. Two designs were open. In the first, the request owns the task and a task that outlives the request is E1577. In the second, a task does not exist on a server. **Chosen: it does not exist on a server.**
- **A2.** A server already has three owners: the request's own awaited promise, `enqueue` for work that outlives it (durable, retried, a `failed` record), and a runner for work for the process's life. A request-owned task is an awaited promise written another way. A task that outlives its request is the floating promise this RFC removes, with a lifetime nobody can see. One way on each side: the browser has tasks, the server has jobs and runners.
- **A8.** Every failure on a server ends in a log record: a `diag` for awaited work, E1577 and the health count for unawaited work. A server-side task would add an error route that reaches only ctx observers, which a server has none of, so there would be failures no log shows.
- **What check reports.** E1209 at a `task` call, found by symbol through aliases and re-exports, in a server-only file (k.boundary), a library's included, or in a file only server-only files import. A component file is client-reachable, so `task` in a component is clean. At run time on a server, outside a document render, `task` throws E1209 before it calls `work`. In a loader that is a 500 with its `diag`; at a module's top level it is a startup throw. During a server render it does nothing, as before. The server marks its process through `@keel/reactive/internal`, which is kernel to kernel.

**2. Silencing with `then`.**
- A rejection handler counts only when the second argument's type is a function type. `.then(f, undefined)` and `.then(f, null)` pass the rejection on.
- A statement of promise-array type floats: `xs.map(async …)` and `Array.from({ length: 3 }, async …)`. The fix wraps it in `await Promise.all(…)`.
- RFC 0242 and this RFC split the work. **E1456 judges whether a promise floats; E1452 judges whether a catch is allowed.** In app code `p.catch(() => {})` and `p.then(f, () => {})` are each one E1452 and no E1456. RFC 0242's line "`void p.catch(g)` in app code is one E1452 and one E1456" must read "one E1452 and no E1456", and its E1452 gains `.then(f, g)` with `g` a function type.

**3. A fix that silences.** `void (save(), 1)` was "fixed" to `await (save(), 1)`, which awaits `1`. Inside an `await` operand, each comma operand but the last, and each `void` operand, is now judged as a statement's value is. The fix is offered only where `await` reaches the promise itself: the expression, a `?:` or logical whose value it is, or a promise array through `Promise.all`. A comma operand, a binding and a callback get no fix.

**4. Silent errors in the browser.** A dropped promise used to reach the platform's `unhandledrejection`, the console and monitoring tools. A task in a root with no `onError`, and with no observer on its `ctx`, now printed nothing. A handler's rejection after unmount was dropped. Now:
- An error no `onError` or Boundary takes, or one that settles after its owner is disposed, is a `keel.unexpected` `error` event on the ctx.
- When no observer receives that event as it is reported, it also goes to `globalThis.reportError` at once, or to `console.error` where `reportError` is missing (k.ctx Reports).
- A throwing `onError` goes the same way.
- The one thing dropped is a rejection with the task's own `signal.reason` after the abort, which is the cancellation itself.
- **The invariant:** no error the kernel takes in a browser ends with neither an observer nor the platform's report. A test asserts it by observing the ctx and replacing `globalThis.reportError`: each error reaches exactly one of them.

**5. A rejection that stops the server.** A reason whose `stack` getter throws, or a revoked `Proxy`, made the listener throw, and Node turned that into an uncaught exception that drained the process. Neither listener throws now. A reason it cannot read is recorded with `frames` `[]`, and a rejection's is still counted.

**6. Missed forms.**
- An `async` method in object-literal shorthand is a function given as a property.
- A union whose members with a call signature are all function types (`EventListenerOrEventListenerObject`) is read by those members, so an async listener passed to `addEventListener` floats.

**7. Stored promises.** This is closed, not left as a blind spot. A `const`, `let` or `var` binding is reported at its name (E1456, or E1453 for a `Result`) when:
- it is not exported;
- its initializer is a promise, promise array or `Result`;
- nothing in its scope reads its name. The checker's references are what count: a write is not a read, and each destructured name stands alone.

Two conformance fixtures in this lane pass only through such a binding, `packages/cli/conformance/hosting-peer-binding.test.ts` and `packages/compiler/conformance/e1011-client-service-map.test.ts`, and they await their call. A `drop(f: () => unknown)` helper in a project or a library counts as dropping a promise: `unknown` counts in a parameter type declared in a file E1456 reads. It does not count in a kernel or plain npm package's type, which the app cannot change (`attempt` awaits its `fn`).

**8. Smaller.**
- A task's error has the form the router's `reportRejection` already uses: `keel.unexpected`, its message `String(reason)`. One kind of event has one form.
- `/__keel/health` is a liveness signal. Only an exit clears it, so a readiness probe on it would hold the instance out of service for good. k.deploy says so.
- Builder notes:
  - `capacitorNet` removes its abort listener when a request ends normally.
  - `devStart`'s `server.close().then(exit, exit)` keeps the close failure's text: it writes one line before it exits 1.
  - std-jobs' `const run: Promise<unknown> = attempt(…)` is typed `Promise<Result<unknown, KeelError>>`, `attempt`'s own type, so E1453 sees it.

### At run time: rejections are counted, exceptions still stop the process
What check cannot see still happens, so ADR-0160 C5's reasoning has to be weighed per kind of failure.

- **What a rejection can corrupt.** By the time a promise rejects, its async frames have unwound as an awaited one's do, `finally` blocks included. The server already serves on after the same rejection when it is awaited (a loader's, an action's). Kernel state changes are synchronous transactions that a throw leaves as they were (k.store), and an action's save is one `commit`. So what a floating rejection can leave behind is held by the failed work itself: a connection not returned, a lock not released, a cache entry half-filled in some package. That state is local and it can accumulate, but the kernel's own state is not in it.
- **What an exception can corrupt.** A synchronous throw from a timer, an emitter or a stream's `error` event can stop any code between two steps of an update, Node's own internals included. Node documents the process as unsafe to resume after one. C5's reasoning holds here, and the exception keeps the drain and exit 1.
- **Denial of service.** Under today's rule a visitor who reaches one floating rejection stops the server with one request. They can keep it down with one request per restart, and the 10 s drain refuses every other visitor first. Under the bounded rule a rejection costs the attacker one E1577 line, like any 500. Reaching the unhealthy mark takes 100 requests, and that mark asks an orchestrator for a replacement on the orchestrator's schedule. It never stops the process.
- **The exit at a cap.** D194 proposed an exit past a count in a window. This RFC drops it. A cap that exits is the attacker's lever again at N requests per window: it raises the price from 1 request to N without closing the hole. On one box with no supervisor it means downtime that lasts until a person acts. The unhealthy mark gives an orchestrator the same signal without handing the decision to the visitor.
- **A8, one box, no supervisor.** Today one GET ends the service until someone restarts it. Under this RFC a rejection never ends it. An exception still does, and the generated compose file's `restart: unless-stopped` brings it back. `docker ps` shows `(unhealthy)` from the image's `HEALTHCHECK` once 100 rejections pile up, and plain Docker does not act on it. With an orchestrator (Kubernetes, a PaaS), `/__keel/health` is the probe.
- **A6, compliance.** Every rejection is one E1577 record naming the route, with no thrown text or personal data, so the count can be read from the log. The 100th adds one E1594 with the time it happened. `keel check` refuses floating promises in the app and in every Keel library, so what remains comes from plain npm packages, which k.library already lists as outside the app's check.
- **The numbers.** 100, counted since start, with no window. A leak a floating rejection leaves is cumulative, so a total is the right measure, and it needs no clock. A steady bug of one per hour gets the instance replaced every four days. A burst trips the mark at once. 100 keeps the stranded resources to a small multiple of one request's before a replacement is asked for, and still far above a bug that fires once.
- **What is configurable.** Nothing. A threshold would be another value on the operator's list and another way to deploy. An operator who wants exit-on-first can probe `/__keel/health` with a lower failure threshold, but a stricter count has no switch. That is listed for the operator below.

`/__keel/health`:
- It is answered by `server.mjs` before every route, guard, identity source and same-site check.
- `GET` and `HEAD` only; it writes no `req` line, so probes do not flood the log.
- The body is `{"status":"ok"}` or `{"status":"unhealthy"}` and nothing else, so a visitor learns only what a probe must.
- `std-health`'s `/health` stays the app's own page and answers `ok` while the server can serve it.

### The render throw's log
A component's throw while the server renders a route level writes one `keel.unexpected` `diag`, `render <id> threw: <text>`, with its `frames`. The text is scrubbed and cut as a loader's. A render reads only what the scrub already holds: loader outputs, factory store states and the decoded input. D194 asked for no thrown text. This RFC gives the render throw the loader's form, for two reasons. A loader's production record already holds scrubbed text, and two record forms for one kind of failure would be two ways. And an operator fixing a render throw needs its message as much as a loader's. No `.pii()` value reaches the record, and the conformance case proves it with a `.pii()` loader field.

### The root, restated (third review)
Three reviews each found forms that discard a failure with check green, and each round added a rule per form. The third found more of the same (a promise given to `drop(_x: unknown)`, `String(p)`, `new Holder(save())`, a promise awaited in one branch) and three larger holes: an `'error'` observer that swallows, a `Result` whose `error` nobody reads, and a component with a `task` that is never an island. A static rule over TypeScript cannot list every way a value is dropped, and "given to a call's argument" was already, in the rule's own words, not floating. So the design is restated as RFC 0251 and RFC 0248 restated theirs: what holds by construction, what a second layer catches, and what is not held.

**Layer (b) first, because it sets the size of (a).** A rejection no code handled always reaches the platform: the browser's `unhandledrejection`, Node's `unhandledRejection`. Keel gives each a report (D33): observers on a page, E1577 and the health count on a server, a record and exit 1 in a command, T0001 in a test. "Handled" at run time means only that a rejection handler was attached. So the run time misses exactly two things: a handler that swallows, and a failure carried as a value (a `Result`, an `error` event), which never rejects. Those two are the whole of what check must hold. Everything else check reports about promises is the same failure told earlier, with a place in the source.

**Layer (a): sinks, and one rule.** Check follows a carrier to a sink (D25). The fourth sink, other code, is where the per-form rules kept growing. It is now stated as allowed (D26), for three personas:
- A2 writes ordinary async code and hands promises to `Promise.all`, a queue, a cache, a library. A refusal there needs an allowed list, and every list is wrong for some honest call.
- L3 ships a service library that takes promises. Under a refusal it would need a way to declare that it takes responsibility. Under D26 it declares nothing: check reads its files, so a swallowing handler in it is E1452 there, and a promise it lets go is reported at run time.
- The agent told to make check pass. A refusal of `unknown` parameters is passed by typing the parameter `Promise<unknown>`, so it would hold nothing. What holds is this: for E1456 the shortest passing edit is the offered fix, `await `, six characters, and it is correct. Laundering takes a new function, is longer, and silences nothing, since the rejection is still reported and still counts toward the health mark.
A `Result` given to code that ignores it is the one laundering no layer catches. It is listed under Not held, and it takes writing a function whose only job is to discard.

The one rule (D27), as k.failures has it: "Code that takes a failure out of its carrier stands in for an owner, so it reads the failure or is refused." Reading (D28): the failure, a property reached from it or a name destructured from it is given as a call's argument or called, returned, thrown, written to something that is itself read, or, for a `KeelError`'s `code`, compared with a string literal or switched on. The last way is new. An expected failure is handled by saying which one it is: `if (!r.ok && r.error.code === 'keel.notFound') return empty()` names the failure it defaults on. A truth test alone names none, so `if (!r.ok) return` is refused.

Who holds which form:
- This lane: a `Result`'s failed branch (E1453), a scope's `onError` and an `'error'` observer (E1456), an owner's failed `Result`, and the fixes.
- RFC 0242 (lane-r-defect, merges first): `catch`, `.catch(g)`, `.then(f, g)`, `Promise.allSettled`, `Promise.any`, control leaving a `finally` (E1452, its D4, D10 and D15), in every file E1456 reads and inside `unsafe` ranges. k.failures cites them and restates none.

**Load-bearing rules and early warnings.** A rule is load-bearing when the form it refuses leaves nothing for the run time to see.
- Load-bearing: every `Result` rule (E1453 at a statement, an unread binding, a return that is dropped, a failure not read); the `onError` and observer reading rules; RFC 0242's E1452 forms; `Promise.race`'s losers (k.floating 5), since `race` attaches a handler to each operand; a `Handler`'s and a task's failed `Result`.
- Early warnings, kept because each is built, cheap and exact: k.floating 1 (statements, at any depth of a result's type), 2 for a promise (unread bindings, collections), 3 (an async function where its promise is dropped), 6 (a promise tested); k.task's at-evaluation call graph and E1209 at check, behind which the run-time refusal stands.
A form a reviewer finds is classified by k.failures A new form before any rule is written.

**The third review's minors, classified.**
- `drop(save())`, a generic `launder(save())`, `Boolean(p)`, `String(p)`, a template string, `switch (p)`, `instanceof` or a type guard then dropped, awaited in one branch only, `new Holder(save())`, `[save()].length`, a tested property access: sink 4 or a test; reported at run time; no rule.
- `[1].forEach(go)`, `go.call`, a tagged template, `o.m()`, getter destructuring, an alias of a `const` function, an inherited constructor, `.then(go)`: the run-time E1209 refusal catches each; no further call-graph rule.
- `keel explain E1456` omits the tested promise: the explain clause now names it.
- A library's `AbortError` after the abort: D34. `signal.reason` is what the platform throws, and many libraries throw their own `DOMException` named `AbortError`. After the owner has stopped, that name says the work stopped as told. Before the abort it is reported as any error. Rejected: every error after the abort (D23).
- `serverProcess.here` replaced by each `createApp`: D35.
- Vite stacks with home paths under `keel dev`: D36, k.cli Dev errors.
- The simulated net in the browser bundle: D36. Evaluating `@keel/ctx/sim` installs the simulation; `@keel/testing` and `keel test`'s setup import it, so a test's `createCtx({ mode: 'sim' })` from `@keel/ctx` is unchanged. Rejected: a `createSimCtx` export, which rewrites about 700 files for the same bytes; and a real ctx as the fallback, which lets a test reach the network.

**The `Result` branch, worked: an optimistic update with rollback.** The commonest real case. An author writes:
```tsx
onClick={async () => {
  const before = list.get()
  list.set(next)
  try { await save(next) } catch (e) { list.set(before); throw e }
}}
```
What check says at each step:
1. E1452 at `try`, `catch in app code: cleanup is try/finally, an expected failure is attempt(fn, expect)`, with k.fixes' fix, since the clause ends in `throw e` and its other statements never name `e`:
```tsx
onClick={async () => {
  const before = list.get()
  list.set(next)
  let done = false
  try { await save(next); done = true } finally { if (!done) { list.set(before) } }
}}
```
That is the correct form when the failure is a bug: the state is put back and the throw reaches the Boundary unchanged.
2. Where a failure of `save` is expected (another device changed the list), the author names it: `const attempted = await attempt(() => save(next), (x) => (x instanceof Stale ? Changed.make({}) : undefined))`. Had they then written `if (!attempted.ok) { list.set(before); return }`: E1453 at `attempted`, `Result's failure not read: return r, or use r.error`. The shortest passing edit is ` attempted` after `return`, and the handler's Boundary reports it (D14); comparing `attempted.error.code` with `'list.changed'` and showing a notice also reads it (D28).
3. Had the author written `try { await save(next) } catch {}`: E1452 with no fix, since only the author knows which failures the empty clause meant to take (k.fixes). Check never writes `if (!attempted.ok) {}`.

**Islands (D32).** The compiler's mark was by position: it bound the root template element of a component calling `effect` or `task`, and app code cannot write a template element, so a leaf with a `task` and a `<Text>` root was served static and its task never ran, with check and build green. Now the kernel's own `effect` and `task` calls record page work on the route level being rendered, so no position is missed. The compiler's `data-k` stays for bindings and handlers. A level with page work that renders no element cannot carry `data-k-island`: E1259, at the render and at check. Cost to an author: a static page with one task ships the runtime and its level's components, as a page with one handler does. The author is told by `counts.pageWork` in `keel build`'s summary. Rejected: a warning per component, which is noise on code that is right; and E1259 for every root the compiler cannot bind, which would make authors wrap a leaf in an element to start a task.

**Builder notes.**
- `@keel/check`: E1453 for a `Result` whose failure nothing reads (flow-insensitive: no read of `r.error` by Reading and no use of `r` at sink 2, 3 or 4); Reading's `code` comparison in `readsParam.ts`; E1456 for an `'error'` observer, by `observe`'s symbol; no `catch` fix of its own (D29); E1259 at check; the explain texts of E1453, E1456 and E1259. No new rule for a call's argument. Comments citing "k.failures rule N" cite k.floating.
- `@keel/reactive`: a task's failed `Result`; `AbortError` after the abort; the mark's set of request contexts.
- `@keel/ctx`: an observer's throw reported; the sim entry and E1609; the size budget is met again by the split, not re-based.
- `@keel/runtime-dom`: the `unhandledrejection` listener, removed on dispose.
- `@keel/server`: page work recorded per level during a render; E1259; `createApp` adds and removes its context.
- `@keel/cli`: E1577 for a command's stray rejection; E1000 under `keel dev` with the bundler's text held back; `counts.pageWork`.
- Apps and examples: the sweep for E1453's new form (`if (!r.ok) return`), each fixed by passing the failure on.

**With RFC 0242.** `.then(f, g)`, `Promise.allSettled`, `Promise.any` and a `catch` are E1452 in app code, a library's files and `unsafe` ranges (k.errors Rules); E1451's and E1452's fixes are k.fixes'; `attempt` takes `expect`; a reading branch raises a bug with `defect`.

## Alternatives
- **Refuse a promise given to a parameter typed `unknown` or a type parameter.** It needs an allowed list for honest calls, and typing the parameter `Promise<unknown>` passes it. Layer (b) reports the rejection either way (D26).
- **One more syntactic rule per form found.** Three rounds of it left more forms each time.
- **A default counts as handling a `Result`** (`r.ok ? r.value : 0`). It is `catch { return 0 }` for a value. Naming the code it defaults on passes (D28).
- **`preventDefault` on the page's `unhandledrejection` and one report through `reportError`.** An embedded Keel piece (K9) would silence the host page's own console report.
- **Keep the exit on every rejection.** This is today's rule. It hands any visitor a restart switch, and on one box with no supervisor that switch means downtime.
- **Exit past a cap in a window (D194).** Rejected above: it is the same switch at N requests.
- **Serve on after an exception too.** A synchronous throw can stop Node's own objects mid-update. Node and C5 agree that a process is not safe to resume after one.
- **Allow `void p` as the explicit discard (typescript-eslint).** `void` changes nothing at run time, and the rejection still reaches the process.
- **A `detach(ctx, p)` API.** A promise with no lifetime: nothing cancels it and nothing owns its scope. `task` is that call with an owner.
- **A kernel-internal error reporter for stdlib packages through an allowlist.** It is a private door. A third party could not build std-offline with what is public.
- **Rebuild the loops on `resource`.** It has no signal and reruns on its reads, and its error is state only a `Match` shows (above).
- **`task` returning a handle or a promise.** A promise would float again. A handle is a second way to end work that a nested scope already ends.
- **The literal `() => void | Promise<void>` as `Handler`.** It refuses an expression body of a non-`void` type.
- **E1456 at a library's `=> void` declaration.** A synchronous callback is right as `=> void`; only a call site shows a promise meeting it.
- **Flag only server code.** A floating promise in a browser is the same bug, an unowned failure, and the rule is cheaper with no exception to it.
- **Mark unhealthy on the first rejection.** An orchestrator's liveness probe would then restart the instance per request, which is today's DoS on a 30 s delay.
- **Health in std-health.** An app that has not listed it would have no probe, and the count lives in the entry, not in a loader's `ctx`.
- **A new section for Process.** `k.leave` was full. A new section's map row passes the `docs.map` budget (1,699 of 1,690), so Process and Health join k.deploy, the production entry's section, at about 3,020 of 3,100 tokens.

## Spec diff
Applied in this commit.
- k.errors (to `implemented`): a Floating promises paragraph; E1456 in Rules; five Conformance clauses.
- k.deploy (to `implemented`): Build points to Process. The Dockerfile gains a `HEALTHCHECK`, and compose gains `restart: unless-stopped`. Process and Health are new paragraphs. E1577 and E1594 join Rules. Conformance gains eight clauses: seven for Process and Health, which replace k.leave's three, and one for the deploy files.
- k.leave (stays `implemented`): the Process paragraph, E1577 and its three Conformance clauses move to k.deploy; the opening sentence points there.
- k.server (to `implemented`): Log gains the render throw's record; one Conformance clause.
- Map: k.errors, k.server and k.deploy read `implemented`; `E155x` no longer lists k.leave.
- k.reactive (to `implemented`): API names `task`; a Tasks paragraph; five Conformance clauses.
- k.errors also: `Handler` and the library callback rule in Floating promises; the callback case reads a union of function types; the browser owners name `task`; one Conformance clause.
- k.aria (to `implemented`): `onKey` returns `boolean | Promise<void>`; the part's handlers are `Handler`s; one Conformance clause.
- k.roles (to `implemented`): a slider's `onInput` is a `Handler<[number]>`, a radio's `onChange` a `Handler`.
- std.headless and std.tables (to `implemented`): callbacks are `Handler`s whose result goes back to the click or key; one Conformance clause each.
- k.deploy: the fixtures' routes are `app.late` and `app.float`, as a real app's route ids are.
- From the builder: k.reactive Tasks says a task started as a module evaluates is its module root's for the page's life, E1209 in any file a server entry reaches by value, and refused at run time because the server entries mark the process first.
- From the builder: k.ctx Reports names the client ctx as the very ctx given to `mount` or `resume`; the first k.errors Floating promises clause lists a binding that is read (`const p = save(); use(p)`) as not floating; k.reactive Tasks gives every task report `data.at` `""`.
- std.shells: aborting a `net.fetch` request, before its headers or at any point of its body, read or not, cancels the native request once while it is in flight, and the driver removes each listener it added once.
- From the review: k.reactive Tasks (browser only, E1209, errors after disposal and from a throwing `onError`, the report form) and four clauses; k.ctx (to `implemented`) a Reports paragraph and one clause; k.errors Floating promises rewritten (promise arrays, unread bindings, `await` operands, method shorthand, listener unions, `unknown` in a project's parameter type, the handler's function type, the fix's limit), E1453 for an unread `Result` binding, Boundaries' late rejection, three clauses; k.deploy the listeners never throw, health is liveness, one clause.
- Second pass: k.task Stopping states the guarantee in place of a code; Owners and At evaluation say a nested function's `await` or body does not count; the build reach counts every import but a type-only one, a side-effect `import './boot.ts'` included; a failed command's E1209 record goes to stdout with its other records, and a server's startup E1209 is a `diag` through its log. k.failures Scope gives E1453's two messages; #12 puts the collection form at the name the call uses. k.sim and k.ctx use `new Request(url, { signal })` and `createCtx({})`. Changed clauses: k.failures #12 and #18; k.task #11 and #12; k.task #15 removed (#16 to #19 become #15 to #18); k.sim's second `signal` clause; k.ctx's bare-ctx clause.
- From the build: E1209's message is `task where no page runs: await it, enqueue a job, use a runner, or start it in a page`, within the 89 characters a diagnostic message holds (docs/OUTPUT.md). A component that starts a task is an island (k.runtime, k.task Hydration). std.sessions' recorder observes `'*'` and its monitor `['save']` (k.ctx Reports). `!` and `typeof` are judged only on a value that is a promise alone. A type parameter the callee also returns is passed on (`unsafe<T>(r, f: () => T): T`). No clause text changed.
- From the build's review: k.failures rule 6 refuses a call whose type includes a promise used only as a test (`!`, `typeof`, a condition, a comparison, `&&`, `||` and `??` so used), and a binding used only so, message `promise tested, not awaited: const p = f(); if (p) await p`; rule 1 counts a statement call whose result holds a promise to two levels; rule 3 says a callback's promise is passed on only where the call's result carries it and is read. Handlers and the Handler's `Result` move to k.errors Handlers, for the section budget. Two clauses added after #13.
- Rule 1's reach has no depth: a property, element, tuple member, index signature, union member or `Map`, `Set`, `Record`, `Array`, `ReadonlyArray` type argument, through aliases and defaults, each type visited once; a function type holds no promise. One site, one diagnostic.
- From the last review: k.failures (new, `implemented`) holds Principle, Reading, Floating promises (rules 1 to 5), Results given to callbacks, Handlers, Scope, Rules and 19 clauses. Nine of the clauses come from k.errors (#1 to #9, amended), and ten are new (#10 to #19).
- k.errors: Floating promises becomes the principle and a pointer. Boundaries takes a handler's failed `Result`. Rules gives E1452's and E1453's new messages, and E1453 adds a `Result` returned where it is dropped. Its nine floating-promise clauses move out.
- k.task (new, `implemented`) holds Task, Failures, Stopping, Owners, Where it runs, At evaluation, Hydration, Simulated time, Rules (E1203, E1209) and 18 clauses. Eight of the clauses come from k.reactive (#1 to #8, #3 amended), and eleven are new (#9 to #19).
- k.reactive: Tasks becomes a pointer, the E1209 rule cites k.task, and its eight task clauses move out.
- k.ctx: Observers takes `kinds`. Reports gains the error-taking rule and the non-client `console.error` line. One clause is amended and three are new, and the `'*'` form is in the first clause.
- k.sim: net honours `signal`; two clauses.
- std.outbox: cites k.task. The map gains rows k.task and k.failures, with E120x and E145x naming them. The glossary's task says what dispose guarantees.
- Glossary: floating promise, task, unhealthy.

- From the root's restatement (D25 to D36):
  - k.failures is rewritten: Principle, Sinks, Reading, Taking a failure, Owners' results, Fixes, Run time, Not held, A new form, Rules, and 12 clauses (7 new; the `onError`, `unsafe` catch, handler `Result` and dropped `Result` clauses kept; the messages clause amended).
  - k.floating (new, `implemented`): the forms 1 to 6, Scope, and the 16 clauses moved from k.failures with their text unchanged but the explain clause, which names the tested promise.
  - k.errors: the Floating promises paragraph, which still held three superseded rules, becomes Failures, a pointer; Rules gives E1453's third message and cites k.floating.
  - k.task: Failures (a failed `Result`; `AbortError` after the abort), Stopping, Where it runs (the mark's ownership), Hydration; clause #3 amended, one clause added after #6.
  - k.runtime (to `implemented`): Page work, Rejections, E1259; four clauses.
  - k.ctx: Observers and Reports (an observer's throw, a page's unhandled rejection); two clauses.
  - k.cli (to `implemented`): Stray rejections, Dev errors; two clauses. k.sim (to `implemented`): Entry, E1609; two clauses.
  - The state area gains the k.floating row; the glossary's floating promise cites k.floating; `tooling/docs-owners.json` gives k.floating to `@keel/check`. `docs/freeze-review.md` still lists k.runtime, k.cli and k.sim as conformance-covered until their new clauses are.
  - Tokens: k.failures about 2,620, k.floating 2,430, k.task 2,980, k.ctx 3,010, k.runtime 2,150, k.sim 2,440, k.cli 1,860, each within 3,100.

## Conformance diff
By the `conformance-writer`, from the spec text.
- From the root's restatement (D25 to D36):
  - Re-cite, text unchanged, from k.failures to k.floating: the header clauses of `errors-E1456-floating.test.ts`, `errors-E1456-handler.test.ts`, `errors-E1453-unread-binding.test.ts`, `failures-E1456-boundaries.test.ts`, `failures-E1456-callback-types.test.ts`, `failures-E1456-collections.test.ts`, `failures-E1456-operands.test.ts`, `failures-E1456-race.test.ts` and `fix-diffs.test.ts`; `explain-E1456-E1209.test.ts` re-quotes its amended clause. `failures-E1456-onerror.test.ts`, `failures-E1453-result-dropped.test.ts` and the handler `Result` case stay k.failures; `failures-messages.test.ts` re-quotes its clause, which gains the third message.
  - New in `packages/check/conformance/`: k.failures' first six clauses (the failed branch not read and read, the `'error'` observer, the four laundering forms that pass, the three fixes, every fix compiles and holds no E1453); the check half of k.runtime's E1259 clause.
  - New in `packages/reactive/conformance/`: k.failures' task `Result` clause; k.task's amended cancellation clause and its two-apps clause (`packages/server/conformance/`).
  - Layer (b), each driving a real unhandled rejection through one platform path and observing the report: k.runtime's `drop(save())` clause in a browser (`packages/runtime-dom/conformance/` under the browser runner); k.cli's `keel build` clause (`packages/cli/conformance/`); the server path is k.deploy's existing `app.float` clauses, and the test path k.test-run's T0001 clause.
  - New in `packages/ctx/conformance/`: k.ctx's two observer-throw clauses. Amended there: the Observers sentence no longer says a throw is dropped, so any case asserting silence is reversed. k.sim's two entry clauses (`packages/ctx/conformance/`, the bundle one beside the size cases).
  - New in `packages/server/conformance/` or `packages/cli/conformance/`: k.runtime's leaf-island clause, its E1259 clause and `counts.pageWork`; k.cli's dev parse-error clause.
- **Reversed:** `packages/server/conformance/leave-process.test.ts`. Its case for "`server.mjs` of a fixture whose loader `/late` schedules a throw … A rejection at module scope names route `-`." quotes the k.leave clause, and the paragraph header above it quotes k.leave Process ("the first one then stops the server listening …"). The new k.deploy clauses split it in two: an exception drains and exits (unchanged behaviour); a rejection, at module scope too, keeps serving. The writer re-cites `leave-process.test.ts`, `packages/server/conformance/leave-process-listeners.test.ts` (the `listenerCount` clause, moved unchanged) and `packages/cli/conformance/dev-uncaught.test.ts` (the dev clause, now naming `/late` and `/float`) to k.deploy's text, and rewrites the rejection case to keep serving.
- New, `packages/server/conformance/deploy-health.test.ts`: the 100-rejection, `HEAD`, headers, 405 and drain-after-mark clauses, over a `keel build` fixture as `leave-process.test.ts` builds one.
- New, `packages/scaffold/conformance/deploy-health-files.test.ts`: the Dockerfile `HEALTHCHECK` and compose `restart` clause. The writer also confirms that `packages/scaffold` and `packages/cli` conformance comparing whole generated Dockerfiles or `compose.yaml` against expected bytes is updated.
- New, `packages/check/conformance/errors-E1456-floating.test.ts`: the five k.errors clauses. `fixtures-by-code.ts` and `fix-diffs.test.ts` gain an E1456 fixture and its `await` fix.
- New in `packages/server/conformance/`: the k.server render-log clause.
- New, `packages/reactive/conformance/reactive-task.test.ts`: the five k.reactive Tasks clauses (the `simulate` one needs `@keel/testing`, so it goes in `packages/testing/conformance/`).
- New, `packages/runtime-dom/conformance/handler-type.test.ts` (or `packages/check/conformance/`, for the E1456 half): the k.errors `Handler` clause.
- **Reversed:** `packages/ui/conformance/roles-native-controls.test.ts:137-139`, which pins slider `onInput` and radio `onChange` as exactly `=> void`. They become `Handler<[number]> | undefined` and `Handler | undefined`.
- New: the k.aria `onKey` promise clause in `packages/ui/conformance/`, and one clause each in `packages/std-headless/conformance/` and `packages/std-tables/conformance/`.
- The deploy-process cases name `app.late` and `app.float`.
- From the review: the four new k.reactive clauses (`packages/reactive/conformance/`; the server one in `packages/server/conformance/`); the k.ctx Reports clause; the three new k.errors clauses in `errors-E1456-floating.test.ts`; the k.deploy unreadable-reason clause in the deploy-process file.
- **Reversed:** the k.reactive clause "A rejection of a task's work after its scope is disposed reaches no `onError`, no Boundary and no observer" becomes a report to the ctx.
- `packages/cli/conformance/hosting-peer-binding.test.ts` and `packages/compiler/conformance/e1011-client-service-map.test.ts`: the unread promise binding awaits its call.

- From the last review: the conformance-writer re-cites the moved clauses, which the ledger keys by section and text:
  - the E1456 tests (`errors-E1456-floating.test.ts`, `errors-E1456-handler.test.ts`, `errors-E1453-unread-binding.test.ts`, `fix-diffs.test.ts`, `fixture-per-code.test.ts`) cite k.failures;
  - `reactive-task.test.ts` and the server and testing task cases cite k.task.
- New in `packages/check/conformance/`: k.failures #10 to #15, #17 to #19, and k.task #9, #10, #14 (the check half) and #15. Also new: the `keel explain` text of E1456 and E1209.
- New in `packages/runtime-dom/conformance/`: k.failures #16, a handler's `Result`.
- New in `packages/reactive/conformance/`: k.task #3 (amended), #14 (the run half), #16 and #17 (with `resume`). #13 is the bundle text, read from the built browser file.
- New in `packages/cli/conformance/` or `packages/server/conformance/`: k.task #11 (each build target and `keel dev`, over a fixture) and #12 (startup).
- New in `packages/testing/conformance/`: k.task #18 and the k.sim `signal` clauses.
- New in `packages/ctx/conformance/` and `runtime-dom/ctx-reports.test.ts`: the k.ctx clauses. That file's existing `observe(ctx, fn)` calls take `['error']` or `'*'`.
- **Reversed:** k.failures #6 and #9. `save().catch(() => {})` no longer passes as a catch with no E1456; it must read `e`. `.catch(h)` in an `unsafe` range is E1452.
- Second pass, for the conformance-writer:
  - Remove: `packages/check/conformance/task-E1210-signal.test.ts`; E1210 in `explain-E1456-E1209.test.ts:40,42`, `fix-diffs.test.ts:366` and `fixtures-by-code.ts:539-540`.
  - Re-quote: `failures-messages.test.ts:1` (k.failures #18); `failures-E1456-collections.test.ts:1,3,24` (#12, the name where the call names it); `task-e1209-run-time.test.ts:1,108-167` (stdout, not stderr); `task-startup-e1209.test.ts:1,19` (a `diag` through the log); `task-sim-net-abort.test.ts:1,3,30` (`new Request(url, { signal })`); `observe-takes-errors.test.ts:1` and `task-console-error.test.ts:1` (`createCtx({})`).
- From the build, re-quote: the E1209 message in `task-e1209-run-time.test.ts:7,23` and `task-on-server.test.ts:94,98`.
- From the build's review, re-quote: `failures-E1456-boundaries.test.ts` and `failures-E1456-operands.test.ts` (rule 6's message and union operands); add the two new k.failures clauses.
- Waiting on RFC 0242 (lane-r-defect) for E1452 in libraries and `unsafe` ranges, `.then(f, g)`, `allSettled` and `any`:
  - k.failures #9 (the `unsafe` catch) and #10;
  - k.task #14's check half, E1203 after `await`.
  This lane merges with or after RFC 0242. Every other clause is this lane's.
## Migration
None. No app is released. The build fixes every E1456 in `apps/*`, `examples/*` and `tooling/fixtures/*`.

## Token impact
- k.errors grows by about 1,200 tokens, to about 2,750; k.reactive by about 615, to about 2,100; k.aria, k.roles, std.headless and std.tables by about 130, 10, 110 and 60. k.deploy grows by about 1,130, to about 3,020 of 3,100. Its next growth needs a split, and Process and Health are the part to split off. k.leave shrinks by about 310. k.server grows by about 190.
- Map: two owners fewer, statuses shorter; `docs.map` stays within 1,690.
- `keel explain E1456` and `E1594`: one catalog entry each, under 300 tokens.
- Last review: k.failures about 2,930 and k.task about 2,760 tokens. k.errors falls to about 2,350, k.reactive to about 1,520, k.ctx rises to about 2,730 and k.sim to about 2,130. The map rises to 1,658 of 1,660, so its next row needs a trim. The keel-client skill is at 3,169 of 3,170 and cannot take the signal sentence, so that sentence is in the glossary.

## Build plan
1. This commit: RFC, ADR, spec text. 2. `conformance-writer`: the clauses above. 3. Build, by package:
- `@keel/check`: `internal/floatingPromises.ts`, run in `typeCheck.ts`'s `pass()` beside `resultDiscards` and sharing its statement walk. Add E1456 to `PIPELINE_CODES.ts`, an `EXPLANATIONS.ts` entry naming the owners and the blind spots, and the fix.
- `@keel/runtime-dom`: export `Handler`; `Host` `onEvent` takes it. `@keel/ui`: every element handler, `on`, `Part`'s handlers (slider and radio included) take `Handler`; `onKey` returns `boolean | Promise<void>`, and the runtime prevents the default for a promise and routes its rejection to the Boundary.
- `@keel/reactive`: `task(ctx, work)` and its Tasks behaviour; it reports to `ctx` through `@keel/ctx/internal`'s `report`, which only a kernel package uses. `@keel/testing`: name a task's work `task` in E1728.
- `@keel/std-offline` (`drain` becomes `void`; `flush` in the outbox's root, settling waiters before a rethrow), `@keel/std-live`, `@keel/std-channels`, `@keel/std-tables`, `@keel/std-capacitor`: the eight sites as above. `@keel/std-headless`, `@keel/std-tables` `DataTable`: `Handler` callbacks returned through `onKey` and `onClick`.
- From the review:
  - `@keel/reactive`: E1209 thrown on a server outside a render, with a process mark `@keel/server` sets through `@keel/reactive/internal`. Reports after disposal and from a throwing `onError`, in `reportRejection`'s form.
  - `@keel/ctx`: the Reports fallback to `reportError` or `console.error`.
  - `@keel/runtime-dom`: a handler's late rejection reported to the ctx.
  - `@keel/check`: E1209 (by symbol, server-only reach); the E1456 forms and fix limit above; E1453 for an unread binding.
  - `@keel/server`: the listeners never throw.
  - Notes: std-capacitor, `devStart`, std-jobs as in 8.
- Apps: golden-1 `AppShell`, household `ShoppingList:48,90`, golden-2 `CatalogPage:174,265,298` drop `void`.
- `@keel/server`: `onUncaught`'s `then` takes the kind. `start` drains on an exception and counts a rejection. At 100 it writes E1594 and sets the mark. `start` answers `/__keel/health` before `app.fetch`, and `page.ts` writes the render `diag`. Update `requestRejections.test.ts` (the floating cases: `stops()` 0, the request answers, health 200), the README's Production entry, and E1577's `see` to `k.deploy`.
- `@keel/scaffold`: the Dockerfile `HEALTHCHECK` and the compose `restart`; then `keel build` regenerates `deploy/` in every app and example.
- The repo: run E1456's pass over `packages/*/src` (kernel and std), so Keel's own code meets the rule its libraries meet, and fix what it finds.
- Docs: the keel-deploy skill (no "exits on a rejection"; health; restart), the keel skill's code list, `docs/THREAT-MODEL.md` item 19, a changeset, `tasks/p1/end-user-review.md` A2.

## For the operator
0. From the root's restatement, each recommended as written:
   - **A promise given to any other code is allowed at check (D26).** Reverse by refusing `unknown` and type-parameter parameters, which needs an allowed list and holds nothing against a retyped parameter.
   - **Comparing a `KeelError`'s `code` counts as reading it (D28).** Reverse by requiring the failure to flow to a call or a return, which refuses `switch (r.error.code)` with a message per case.
   - **`if (r.ok) use(r.value)` with no failed branch is E1453.** It is the principle applied; the sweep of apps and examples shows its cost.
   - **A task's failed `Result` is reported (D30)**, and **an `AbortError` after the abort is cancellation (D34).**
   - **Page work makes its level an island with no warning, and `counts.pageWork` tells the author (D32).**
   - **The simulation is installed by importing `@keel/ctx/sim` (D36)**, not a new `createSimCtx` call.
1. **A rejection never stops the process; an exception still does.** Recommended. Reverse by restoring an exit at a cap, which gives the attacker a restart at N requests.
2. **100 since start, not configurable.** Recommended: one deploy shape and a short environment list. Reverse by adding `KEEL_UNHEALTHY_AFTER` for an operator who must restart on the first rejection.
3. **The render throw's record holds scrubbed thrown text, like a loader's**, not the bare line D194 asked for. Recommended: one record form, and the operator gets the cause.
4. **A kernel `/__keel/health` beside std-health's `/health`.** Recommended: the probe is the operator's and needs no opt-in; std-health stays an app page. Reverse by folding std-health into it, which removes a stdlib module.
5. **`task(ctx, work)` in `@keel/reactive` as the one browser owner of work with a lifetime.** Recommended: structured concurrency, public, with an error route a third party also gets. Reverse by widening `resource`, which would give one primitive two lifetimes.
6. **A task does not exist on a server (E1209).** Recommended: a server has jobs, runners and awaited promises, and each failure there reaches the log. Reverse by making a task request-owned, which gives two ways to await.
7. **`keel evidence` does not yet list the plain npm packages reachable from server code**, which are the residual E1456 cannot see (A6, L6). Recommended as a follow-up backlog line, not in this RFC.
8. **Open: a checkable signal rule.** A `fetch` or `ctx.net.fetch` call inside task work whose `Request` is given no `signal`, where the task's `signal` is in scope, could be refused: the fix (`new Request(url, { signal })`) is always possible and the mistake is real, since the request runs on after unmount. Not added; proposed for a later RFC.
