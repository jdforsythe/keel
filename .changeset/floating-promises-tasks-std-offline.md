---
"@keel/std-offline": minor
---

`drain` returns nothing: its work is a task of the caller's scope. The flush loop runs as a task of the outbox's scope, and a throw in it is the ctx's `error` event, not an unhandled rejection.
