---
"@keel/server": minor
---

The production entry serves on after an unhandled rejection: each writes its E1577 record, and the 100th since start writes one E1594 and marks the instance unhealthy. An uncaught exception still drains and exits 1. `server.mjs` answers `GET` and `HEAD` of `/__keel/health` (200 `{"status":"ok"}` or 503 `{"status":"unhealthy"}`, `no-store`, `nosniff`, 405 for another method, no `req` record). A component's throw while the server renders a route level logs one `keel.unexpected` `render <id> threw: <text>` diag, scrubbed as a loader's, with its frames. The cleanup of a live loader's iterator that throws is logged as the loader's throw.
