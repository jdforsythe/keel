---
"@keel/std-jobs": patch
---

The queue runner resolves once every job run in flight has stopped, then frees their leases.
