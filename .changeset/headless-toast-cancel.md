---
"@keel/std-headless": patch
---

A status toast whose expiry wait is cancelled before its task runs (a toast disposed in the render that showed it) settles the wait as the cancellation; no rejection reaches the process.
