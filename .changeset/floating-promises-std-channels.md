---
"@keel/std-channels": patch
---

A stream's store watch released while it is starting stops as it starts listening. A subscription's read loop is a task of its own scope, which `close` disposes.
