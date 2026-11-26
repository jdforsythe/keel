---
"@keel/scaffold": minor
---

The generated Dockerfile has a `HEALTHCHECK` probing `/__keel/health` on `PORT` every 30 s with a 5 s timeout, and each service in the generated `compose.yaml` has `restart: unless-stopped`.
