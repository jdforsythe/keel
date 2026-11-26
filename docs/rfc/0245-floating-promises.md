# RFC 0245: a floating promise is refused at check; an unawaited rejection no longer stops the server

Status: accepted (ADR-0268), accepted by the orchestrator on 2026-11-26, to be confirmed by the operator. Amends ADR-0160 C5. Amends k.errors (Floating promises, Rules, Conformance), k.deploy (Build, Deploy files, Process, Health, Rules, Conformance), k.leave (Process moves to k.deploy), k.server (Log, Conformance) and the map. New codes E1456 and E1594. Two glossary terms: floating promise, unhealthy. From the A2 end-user review (`tasks/p1/end-user-review.md`).

## Decisions
- D1: E1456, an error in `keel check`'s type pass: a promise that is an expression statement's value (`void` included), or an async function given where the type it meets drops its promise. It reads app code, `unsafe/` lifted ranges and installed Keel libraries. Fix: `await` in an `async` body.
- D2: Keel has no fire-and-forget. Work that outlives its caller is a job (`enqueue`) or a runner on the server, a `resource` in a component, a returned promise in a handler.
- D3: in production an `unhandledRejection` writes E1577 and the process keeps serving. An `uncaughtException` keeps today's drain and exit 1.
- D4: the 100th rejection since start writes E1594 and marks the instance unhealthy until it exits; nothing exits on a rejection, and nothing is configurable.
- D5: `server.mjs` answers `/__keel/health`, 200 or 503. The generated Dockerfile probes it; the generated compose file restarts a service that exits.
- D6: a component's server-render throw logs one `keel.unexpected` `diag` `render <id> threw: <text>`, scrubbed and cut as a loader's.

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

Kernel callbacks the kernel awaits must say so in their types. Today a k.ui element's `onClick` is typed `() => void` (`packages/ui/src`). Yet its Boundary already takes the rejection of a promise a handler returns (k.errors Boundaries). Those types become `() => void | Promise<void>`. So do `on`, a loader's and an action's `fn`, guards and `Runner.run`, which already return promises. Passing an async function to them then stays clean. The types become honest about what the runtime does.

**Where a detached start points.** Keel has none, and adds none. The existing owners are:
- `enqueue` (std.jobs): an awaited `Result` that is durable, with retries and a `failed` record.
- A runner (k.topology Runners): a rejection is a `keel.unexpected` diag and a rerun after 1,000 ms.
- `resource` (k.reactive): a rejection is its `error` state.
- A handler's returned promise: its Boundary owns it.

A fire-and-forget API would be a second way, and would put back the unowned rejection this RFC removes. The fix diff inserts `await` only inside an `async` body. Elsewhere `keel explain E1456` names the four owners.

**Cost.** E1456 needs no new program and no file the type pass does not already read. A statement costs one type query, shared with E1453's visit of the same node. A callback costs one resolved signature per call that passes a function. The checker caches signatures in node links while it builds diagnostics, so the extra time is a walk, not a second check. The type cache keys E1456 results like the others. The build measures `keel check` warm on golden-1 before and after, against k.check's "under 1 s warm". With `types: false` there is no E1456, as with E1453.

**How exact.** It is exact for what the types say. These are its blind spots, stated in the RFC and in `keel explain`:
- A promise typed `any` or `unknown`, for example from `JSON.parse` or an untyped JavaScript import.
- A promise stored and never read (`const p = f()`). Unused-binding checks see that; this rule does not follow data.
- A promise given to a function that drops it inside. The callee owns what it was given.
- A function cast or widened to a `void` return before it is passed.
- A rejection made inside a plain npm package (persona L6): check reads only that package's `.d.ts`. The app's own call into it is judged by its types; its inner code is not.

The A2 case is a Keel library, whose files the app's check reads. So that review's library fails the app's `keel check` before it ships.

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
- **A `detach(ctx, p)` API.** That would be a second way, and the rejection still needs an owner. Jobs and runners are the owners.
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
- Glossary: floating promise, unhealthy.

## Conformance diff
By the `conformance-writer`, from the spec text.
- **Reversed:** `packages/server/conformance/leave-process.test.ts`. Its case for "`server.mjs` of a fixture whose loader `/late` schedules a throw … A rejection at module scope names route `-`." quotes the k.leave clause, and the paragraph header above it quotes k.leave Process ("the first one then stops the server listening …"). The new k.deploy clauses split it in two: an exception drains and exits (unchanged behaviour); a rejection, at module scope too, keeps serving. The writer re-cites `leave-process.test.ts`, `packages/server/conformance/leave-process-listeners.test.ts` (the `listenerCount` clause, moved unchanged) and `packages/cli/conformance/dev-uncaught.test.ts` (the dev clause, now naming `/late` and `/float`) to k.deploy's text, and rewrites the rejection case to keep serving.
- New, `packages/server/conformance/deploy-health.test.ts`: the 100-rejection, `HEAD`, headers, 405 and drain-after-mark clauses, over a `keel build` fixture as `leave-process.test.ts` builds one.
- New, `packages/scaffold/conformance/deploy-health-files.test.ts`: the Dockerfile `HEALTHCHECK` and compose `restart` clause. The writer also confirms that `packages/scaffold` and `packages/cli` conformance comparing whole generated Dockerfiles or `compose.yaml` against expected bytes is updated.
- New, `packages/check/conformance/errors-E1456-floating.test.ts`: the five k.errors clauses. `fixtures-by-code.ts` and `fix-diffs.test.ts` gain an E1456 fixture and its `await` fix.
- New in `packages/server/conformance/`: the k.server render-log clause.

## Migration
None. No app is released. The build fixes every E1456 in `apps/*`, `examples/*` and `tooling/fixtures/*`.

## Token impact
- k.errors grows by about 860 tokens, to about 2,400. k.deploy grows by about 1,130, to about 3,020 of 3,100. Its next growth needs a split, and Process and Health are the part to split off. k.leave shrinks by about 310. k.server grows by about 190.
- Map: two owners fewer, statuses shorter; `docs.map` stays within 1,690.
- `keel explain E1456` and `E1594`: one catalog entry each, under 300 tokens.

## Build plan
1. This commit: RFC, ADR, spec text. 2. `conformance-writer`: the clauses above. 3. Build, by package:
- `@keel/check`: `internal/floatingPromises.ts`, run in `typeCheck.ts`'s `pass()` beside `resultDiscards` and sharing its statement walk. Add E1456 to `PIPELINE_CODES.ts`, an `EXPLANATIONS.ts` entry naming the owners and the blind spots, and the fix.
- `@keel/ui`, `@keel/runtime-dom`, `@keel/router`, `@keel/server`: callback types the kernel awaits return `void | Promise<void>`: event handler props, `on`, guards. Confirm that the runtime awaits each one it types so.
- `@keel/server`: `onUncaught`'s `then` takes the kind. `start` drains on an exception and counts a rejection. At 100 it writes E1594 and sets the mark. `start` answers `/__keel/health` before `app.fetch`, and `page.ts` writes the render `diag`. Update `requestRejections.test.ts` (the floating cases: `stops()` 0, the request answers, health 200), the README's Production entry, and E1577's `see` to `k.deploy`.
- `@keel/scaffold`: the Dockerfile `HEALTHCHECK` and the compose `restart`; then `keel build` regenerates `deploy/` in every app and example.
- The repo: run E1456's pass over `packages/*/src` (kernel and std), so Keel's own code meets the rule its libraries meet, and fix what it finds.
- Docs: the keel-deploy skill (no "exits on a rejection"; health; restart), the keel skill's code list, `docs/THREAT-MODEL.md` item 19, a changeset, `tasks/p1/end-user-review.md` A2.

## For the operator
1. **A rejection never stops the process; an exception still does.** Recommended. Reverse by restoring an exit at a cap, which gives the attacker a restart at N requests.
2. **100 since start, not configurable.** Recommended: one deploy shape and a short environment list. Reverse by adding `KEEL_UNHEALTHY_AFTER` for an operator who must restart on the first rejection.
3. **The render throw's record holds scrubbed thrown text, like a loader's**, not the bare line D194 asked for. Recommended: one record form, and the operator gets the cause.
4. **A kernel `/__keel/health` beside std-health's `/health`.** Recommended: the probe is the operator's and needs no opt-in; std-health stays an app page. Reverse by folding std-health into it, which removes a stdlib module.
5. **`keel evidence` does not yet list the plain npm packages reachable from server code**, which are the residual E1456 cannot see (A6, L6). Recommended as a follow-up backlog line, not in this RFC.
