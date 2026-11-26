---
"@keel/std-postgres": patch
---

A `pglite:` folder that needs room opens once the folders it evicts have closed, and fails if a close fails. A URL's next listening connection opens once the last one has ended. A failed open, migration or compile is forgotten so the next call tries again, as before.
