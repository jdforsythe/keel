---
"@keel/std-db": patch
---

The Postgres storage listener's `close` resolves once every connection end and idle stop in flight has settled.
