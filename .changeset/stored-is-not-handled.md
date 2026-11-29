---
"@keel/check": minor
"@keel/ui": minor
"@keel/runtime-dom": minor
---

Stored is not handled (k.stored, k.given). `keel check` asks that a promise or a `Result` put in a name, a collection, a property or a parameter has its outcome read: awaited, its `error` read, returned, or given where the type it meets keeps it. `.length`, `.size`, `typeof` and a parameter typed `unknown` read nothing; a read counts in the function that declares the place or a used function inside it; a cycle of moves reads nothing. A carrier given where its type is lost (`unknown`, `any`, an uncarried type parameter) is refused at the value. E1456 and E1453 gain these forms, each with a message that says what to write. An `async` function given to a listener, a timer or a name that drops its promise has a message for each place (k.floating 3), read through a cast and through `handleEvent`. A collection of `Result`s dropped as a statement (`await Promise.all(items.map(save))`), a function that declares no parameter for a carrier its function type gives it, a default value nothing reads and a collection of objects with a `Result` property are refused too.

`out.task(work)` on a host element code's `out` (k.host-work): a task the `Host` element owns, started from any callback. `work` gets `out.signal`; its rejection or failed `Result` goes to the nearest `Boundary` with `data.at` the element's id. A raw listener in host element code is never `async`: `node.addEventListener('click', () => out.task(work))`, which the E1456 fix writes inside a `mount`.
