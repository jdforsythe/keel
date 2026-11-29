---
"@keel/compiler": patch
---

A command that exits or is interrupted (`SIGINT`, `SIGTERM`) while an evaluator runs now removes that evaluator's working folder and its bundle's folder as well as ending it.
