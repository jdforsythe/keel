---
"@keel/router": patch
---

A routed `Form`'s submit is registered through the runtime's `on`, so a rejected submit reaches the nearest Boundary. A history pop, link click, first load or mount request that rejects is one ctx `error` event (`keel.unexpected`); a shell form's pending state clears when its mount request fails too.
