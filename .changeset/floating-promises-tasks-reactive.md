---
"@keel/reactive": minor
---

`task(ctx, work)` starts browser work the running scope owns: `work` gets an `AbortSignal` the scope's disposal aborts, runs in a microtask, and a rejection reaches the nearest `onError` or Boundary, else the ctx as an `error` event; a server render does not run it.
On a server, outside a document render, `task` throws E1209. A rejection after the scope is disposed, or one a throwing `onError` raises, is reported to the ctx; only the task's own cancellation is dropped.
