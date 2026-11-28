---
"@keel/check": minor
"@keel/reactive": minor
"@keel/ctx": minor
"@keel/runtime-dom": minor
"@keel/server": minor
"@keel/cli": minor
---

A failure is read or reported (k.failures). `keel check` reports E1453 at a `Result` whose failure nothing reads (name its `code`, return it, or hand it on), E1456 at an `'error'` observer or `onError` that reads nothing, E1259 where a route component with page work renders no element, and E1203 at a `task` after an `await`. A task's failed `Result` is reported, and an `AbortError` after the abort is its cancellation. The simulated ctx is the entry `@keel/ctx/sim` (E1609 without it). An observer's throw goes to the platform's report. `mount` and `resume` hand a page's unhandled rejections to the ctx's observers. A route level is an island when its components call `effect` or `task`, whatever their root. `keel build` and `keel check` turn a stray rejection into E1577 and exit 1, `keel build` counts `pageWork`, and `keel dev` writes a module that does not parse as one E1000 record.
