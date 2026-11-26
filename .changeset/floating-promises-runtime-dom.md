---
"@keel/runtime-dom": minor
---

A host element's `onEvent` is typed to return `void` or `Promise<void>`; a rejection of its promise reaches the nearest Boundary.
