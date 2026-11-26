---
"@keel/ctx": minor
---

An `error` event on a client ctx (the ctx a `mount` or `resume` renders with) that no observer receives also goes to `globalThis.reportError`, or one `console.error` line where that is missing, so no error ends unseen.
