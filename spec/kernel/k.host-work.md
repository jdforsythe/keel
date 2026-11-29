# k.host-work: Host element work
status: implemented

**Work.** `out`, the third argument of a host element code's `mount` (k.host-code), carries `task(work)`, `work: (signal: AbortSignal) => Promise<unknown>`, beside `emit` and `signal`. `out.task(work)` starts a task (k.task) that the `Host` element's scope owns and returns nothing. It needs no running scope and no ctx, so any callback of the code may call it: a raw DOM listener, a timer, an outside library's callback, `mount` and `update` themselves. `work` runs in a microtask after the call and gets `out.signal`. After `dispose`, `out.task` calls nothing; nor does it under a root made with no ctx, which `mount` and `resume` (k.runtime) never make.

**One way.** A callback in host element code that the outside world calls is never `async`: nothing there owns its promise (k.floating 3). It does one of two things:
- `out.emit(e)` for what the app does with the event: a transaction, logged and replayed without the outside code;
- `out.task(work)` for the code's own awaiting work: a fetch the outside library needs, a script it loads, a call into it that returns a promise.

```ts
// modules/charts/pingMark.ts
import { hostCode } from '@keel/ui'
import type { Infer } from '@keel/schema'
import type { PingIn } from './PingIn.schema.ts'
import { ping } from './ping.ts' // ping(signal): Promise<void>

export const pingMark = hostCode<Infer<typeof PingIn>, never, undefined>({
  mount(node, _value, out) {
    node.addEventListener('click', () => out.task((signal) => ping(signal)), { signal: out.signal })
    return undefined
  },
})
```

**Failures.** A rejection of `work`, a throw before its first `await`, and a failed `Result` it resolves to are reported as a task's are (k.task Failures, k.failures Owners' results): to the nearest `Boundary`, whose fallback gets `data.at` the element's id, as for a throw from `mount` (k.host-code); with no `Boundary`, or after `dispose`, to the ctx with `data.at` `""`, as k.task says. A rejection
 after `out.signal` aborted is the cancellation, as k.task says. Nothing of it reaches the page's unhandled-rejection report.

**Harness.** The harness never runs `code` (k.host-element), so no `out.task` runs under it; an end-to-end test (k.e2e) is where one runs.

**Conformance.**
- With a `Host` inside a `Boundary`, a `mount` that calls `out.task(async () => { throw new Error('x') })` from a `click` listener on `node` renders the Boundary's fallback after one click, with `keel.unexpected` and `data.at` the element's id, and no `unhandledrejection` event fires on the window.
- `out.task` whose work resolves to `err({ code: 'orders.locked', message: 'm', data: null })` renders that fallback with message `orders.locked`; one that resolves to `ok(1)`, or to `7`, renders none.
- `work` is not called in the turn of `out.task(work)`: a write it makes before its first `await` is seen only after a microtask.
- The `signal` that `work` gets is `out.signal`: removing the element through an `If` aborts it, and work that then rejects with `signal.reason` reports nothing.
- `out.task(work)` called after `dispose` never calls `work` and reports nothing.
- `out.task` called in `mount` itself, outside any listener, runs `work` once.
- In `modules/m/mark.ts`, `node.addEventListener('click', () => out.task(async () => { await save() }))` inside `mount(node, value, out)` is no E1456, and `node.addEventListener('click', async () => { await save() })` there is one (k.floating).
