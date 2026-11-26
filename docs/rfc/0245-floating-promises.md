# RFC 0245: a floating promise is refused at check; an unawaited rejection no longer stops the server

Status: accepted (ADR-0268), accepted by the orchestrator on 2026-11-26, to be confirmed by the operator. Amends ADR-0160 C5. Amends k.errors (Floating promises, Rules, Conformance), k.deploy (Build, Deploy files, Process, Health, Rules, Conformance), k.leave (Process moves to k.deploy), k.server (Log, Conformance) and the map. New codes E1456 and E1594. Two glossary terms: floating promise, unhealthy. From the A2 end-user review (`tasks/p1/end-user-review.md`).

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
- A promise stored and never read (`const p = f()`). Unused-binding checks see that; this rule does not follow data.
- A promise given to a function that drops it inside. The callee owns what it was given.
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
5. `std-channels/src/subscribe.ts:98`: a nested scope per subscription, a child of the caller's or a root where none runs:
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

## Alternatives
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
- std.shells: aborting a `net.fetch` request, before its headers or at any point of its body, read or not, cancels the native request once while it is in flight, and the driver removes each listener it added once.
- Glossary: floating promise, task, unhealthy.

## Conformance diff
By the `conformance-writer`, from the spec text.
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

## Migration
None. No app is released. The build fixes every E1456 in `apps/*`, `examples/*` and `tooling/fixtures/*`.

## Token impact
- k.errors grows by about 1,200 tokens, to about 2,750; k.reactive by about 615, to about 2,100; k.aria, k.roles, std.headless and std.tables by about 130, 10, 110 and 60. k.deploy grows by about 1,130, to about 3,020 of 3,100. Its next growth needs a split, and Process and Health are the part to split off. k.leave shrinks by about 310. k.server grows by about 190.
- Map: two owners fewer, statuses shorter; `docs.map` stays within 1,690.
- `keel explain E1456` and `E1594`: one catalog entry each, under 300 tokens.

## Build plan
1. This commit: RFC, ADR, spec text. 2. `conformance-writer`: the clauses above. 3. Build, by package:
- `@keel/check`: `internal/floatingPromises.ts`, run in `typeCheck.ts`'s `pass()` beside `resultDiscards` and sharing its statement walk. Add E1456 to `PIPELINE_CODES.ts`, an `EXPLANATIONS.ts` entry naming the owners and the blind spots, and the fix.
- `@keel/runtime-dom`: export `Handler`; `Host` `onEvent` takes it. `@keel/ui`: every element handler, `on`, `Part`'s handlers (slider and radio included) take `Handler`; `onKey` returns `boolean | Promise<void>`, and the runtime prevents the default for a promise and routes its rejection to the Boundary.
- `@keel/reactive`: `task(ctx, work)` and its Tasks behaviour; it reports to `ctx` through `@keel/ctx/internal`'s `report`, which only a kernel package uses. `@keel/testing`: name a task's work `task` in E1728.
- `@keel/std-offline` (`drain` becomes `void`; `flush` in the outbox's root, settling waiters before a rethrow), `@keel/std-live`, `@keel/std-channels`, `@keel/std-tables`, `@keel/std-capacitor`: the eight sites as above. `@keel/std-headless`, `@keel/std-tables` `DataTable`: `Handler` callbacks returned through `onKey` and `onClick`.
- Apps: golden-1 `AppShell`, household `ShoppingList:48,90`, golden-2 `CatalogPage:174,265,298` drop `void`.
- `@keel/server`: `onUncaught`'s `then` takes the kind. `start` drains on an exception and counts a rejection. At 100 it writes E1594 and sets the mark. `start` answers `/__keel/health` before `app.fetch`, and `page.ts` writes the render `diag`. Update `requestRejections.test.ts` (the floating cases: `stops()` 0, the request answers, health 200), the README's Production entry, and E1577's `see` to `k.deploy`.
- `@keel/scaffold`: the Dockerfile `HEALTHCHECK` and the compose `restart`; then `keel build` regenerates `deploy/` in every app and example.
- The repo: run E1456's pass over `packages/*/src` (kernel and std), so Keel's own code meets the rule its libraries meet, and fix what it finds.
- Docs: the keel-deploy skill (no "exits on a rejection"; health; restart), the keel skill's code list, `docs/THREAT-MODEL.md` item 19, a changeset, `tasks/p1/end-user-review.md` A2.

## For the operator
1. **A rejection never stops the process; an exception still does.** Recommended. Reverse by restoring an exit at a cap, which gives the attacker a restart at N requests.
2. **100 since start, not configurable.** Recommended: one deploy shape and a short environment list. Reverse by adding `KEEL_UNHEALTHY_AFTER` for an operator who must restart on the first rejection.
3. **The render throw's record holds scrubbed thrown text, like a loader's**, not the bare line D194 asked for. Recommended: one record form, and the operator gets the cause.
4. **A kernel `/__keel/health` beside std-health's `/health`.** Recommended: the probe is the operator's and needs no opt-in; std-health stays an app page. Reverse by folding std-health into it, which removes a stdlib module.
5. **`task(ctx, work)` in `@keel/reactive` as the one browser owner of work with a lifetime.** Recommended: structured concurrency, public, with an error route a third party also gets. Reverse by widening `resource`, which would give one primitive two lifetimes.
6. **`.then(f, g)` with two arguments counts as handling a rejection.** E1452 refuses `.catch` in app code but not that form, so it is a catch `attempt` does not see. Recommended as a follow-up for E1452, not in this RFC.
7. **`keel evidence` does not yet list the plain npm packages reachable from server code**, which are the residual E1456 cannot see (A6, L6). Recommended as a follow-up backlog line, not in this RFC.
