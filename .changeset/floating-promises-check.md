---
"@keel/check": minor
---

`keel check` reports E1456 for a floating promise: a promise left as a statement (through parentheses, `void`, comma operands and the branches of `?:`, `&&`, `||`, `??`) or a promise-returning function given where the function type it meets drops the promise. It reads app code, `unsafe/` lifted ranges and installed Keel libraries; a statement directly in an `async` body carries a fix that inserts `await`. `keel explain` covers E1456 and E1594.
E1209 reports a `task` call in server-only code. E1456 also covers promise arrays, unread promise bindings (E1453 for a `Result`), `await` operands' comma and `void` operands, async methods in shorthand, listener unions and a project's `() => unknown` parameter; a rejection handler counts only when it has a function type.
