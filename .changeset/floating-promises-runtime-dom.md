---
"@keel/runtime-dom": minor
---

A host element's `onEvent` is typed to return `void` or `Promise<void>`; a rejection of its promise reaches the nearest Boundary. `Handler<A>` is exported: the type of every callback the kernel owns.
