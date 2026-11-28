---
"@keel/compiler": patch
---

An evaluator on Node 22 no longer ends with exit 1 (E1049) when its evaluation outlasts the setup of Node's HTTP parser: the bootstrap lets the WebAssembly work that Node's lazily loaded globals start finish before the bundle's banner replaces `WebAssembly`, so an unsettled top-level await is E1048 and a slow evaluation gives its result.
