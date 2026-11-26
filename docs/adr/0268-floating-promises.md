# ADR-0268: a floating promise is refused at check; an unawaited rejection no longer stops the server (RFC 0245)

**Status:** accepted (orchestrator, 2026-11-26). Amends ADR-0160 C5.

**Context.** In the A2 review, a library's server-render code left a rejected promise nobody awaited. Under ADR-0160 C5 the production entry wrote E1577, drained and exited 1, so any visitor could restart the server with one GET. A failure the server awaits already fails only its request. `keel check` had no floating-promise rule. The generated deploy files had no restart policy and no health probe. A component's render throw logged no `diag`.

**Decision.**
- E1456, in the check's type pass, over app code, `unsafe/` lifted ranges and installed Keel libraries. It reports a promise that is an expression statement's value (`void` included, wherever E1453 does not report) and an async function given where the type it meets drops its promise. Fix: `await` in an `async` body. Kernel callback types the kernel awaits return `void | Promise<void>`.
- Keel has no fire-and-forget. Work that outlives its caller is a job, a runner, a `resource`, or a handler's returned promise.
- C5 is amended. In production an `unhandledRejection` writes E1577 and the process keeps serving. An `uncaughtException` keeps the 10,000 ms drain and exit 1.
- The 100th rejection since start writes E1594 and marks the instance unhealthy until it exits. No rejection exits the process, and nothing is configurable.
- `server.mjs` answers `GET`/`HEAD /__keel/health`: 200 `{"status":"ok"}`, or 503 `{"status":"unhealthy"}` once marked. It writes no `req` record. The generated Dockerfile probes it, and compose services restart with `unless-stopped`.
- A component's server-render throw logs one `keel.unexpected` `diag` `render <id> threw: <text>`, scrubbed and cut as a loader's.
- In the browser, work that outlives its call is a task: `task(ctx, work)` (`@keel/reactive`), owned by the running scope. Disposal aborts the `AbortSignal` the work receives. A rejection goes to the nearest `onError` or Boundary, else to the ctx's `error` report. A server render does not run it. `resource` stays the owner of a value.
- `Handler<A>`, `((...a: A) => void) | ((...a: A) => Promise<void>)` from `@keel/runtime-dom`, types every callback whose promise the kernel owns, a slider's `onInput` and a radio's `onChange` among them. `onKey` returns `boolean | Promise<void>`, and a promise counts as handled.
- A component library types its callback props `Handler` and returns their result. E1456 is at the app's `async` argument to a `=> void` prop, and at a library statement that drops a `Handler`'s result. Nothing is reported at a declaration.
- A task is browser work: E1209 at a `task` call in server-only code, and thrown on a server outside a document render. Server work is awaited, a job or a runner.
- An error no `onError` or Boundary takes, a late one, or one a throwing `onError` raises, is a ctx `error` event, in `reportRejection`'s form; unobserved, it also goes to `reportError` (else `console.error`). Only the task's own cancellation is dropped.
- E1456 also covers promise arrays, unread promise bindings (E1453 for an unread `Result`), comma and `void` operands inside `await`, method shorthand, listener unions, and a project's `() => unknown` parameter. A rejection handler counts only when it has a function type, and E1452 judges it as a catch. The fix is offered only where it awaits the promise itself.
- The process listeners never throw. `/__keel/health` is a liveness signal.
- Process and Health live in k.deploy; k.leave keeps what a request leaves.

- One principle (k.failures): a failure is either handled by code that reads it or reaches an owner that reports it; no form discards one. Floating promises live in k.failures and tasks in k.task.
- A `Handler`'s failed `Result` reaches its Boundary as a throw would. A `Result` returned where the callback's type drops it is E1453. E1452's and E1453's messages name a fix that keeps the failure seen.
- E1456 also refuses:
  - a scope's `onError` that does not read its error;
  - a promise stored where nothing reads it;
  - literal, `!` and `typeof` operands;
  - async functions in arrays and on `on…` DOM properties;
  - a project's type-parameter return;
  - race losers.
  Rejection handlers, `allSettled` and `any` are RFC 0242's E1452. This RFC merges with or after RFC 0242.
- `observe(ctx, kinds, fn)`: only an observer naming `'error'` takes errors, and `'*'` takes none. Off a client ctx, an error no observer takes goes to `console.error`.
- No task runs outside a page in a browser. Each process that evaluates app code without a page marks itself first, the evaluator of RFC 0251 among them. E1209 there is a record and exit 1, never a stack or a silent rejection.
- Module evaluation is a call-graph rule at check. Unresolvable calls are left to the run-time refusal.
- No owner across `await`: E1203 names `owner()` capture. Dispose aborts `signal` and drops the result. No code requires reading `signal`; work that should stop early reads it. Cancellation is `signal.reason`, or a `cause` chain that reaches it.
**Alternatives.**
- Exit on every rejection: one request restarts the server.
- Exit past a cap in a window: the same switch at N requests.
- Serve on after an exception: Node's own state can be mid-update.
- `void` as a discard: the rejection still reaches the process.
- A `detach` API: a second way, with no owner for the rejection.
- An allowlisted internal reporter for stdlib packages: a door a third party lacks.
- Loops on `resource`: no signal, it reruns on its reads, and its error is state.
- Unhealthy on the first rejection: an orchestrator restarts the instance per request.
- Health only in std-health: an app that does not list it has no probe.
- A request-owned task on a server: a second way to await, and a failure route no server log shows.

- Refusing a `Handler` that returns a `Result`: an agent would hide the failure with `void` to pass check.
- Inheriting the owner across `await`: a browser has no async context, so the guess would attach work to the wrong scope.
- Every error after the abort counts as cancellation: a real failure would be discarded.
- An untyped catch-all observer that takes errors: one feature watching `net` silenced every error.
**Consequences.**
- The A2 library fails the app's `keel check`. What check cannot see (a plain npm package's own code, a promise typed `any`, one stored and never read) costs a log line and counts toward the mark, not the service.
- An instance can serve on with a library's stranded state until 100 rejections.
- k.deploy is near its section limit.
- ADR-0160's supervisor consequence holds for exceptions, and the generated compose file now provides that supervisor.
- Every app observer names its kinds. std-offline's `drain` names `net`, and a reporter names `error`.
- The map is at 1,658 of 1,660 tokens.
