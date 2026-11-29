---
"@keel/compiler": patch
"@keel/cli": patch
---

`keel dev` tells the Vite plugin before it listens that it derives `routes.json` itself (`api.ownRoutes`): the plugin's start evaluates the tokens alone, and an edit to a file only the routes read starts no second evaluation in the plugin. The inspect document's `routes` is empty until the first derivation arrives.

Each refresh hands the plugin its evaluation's problems (`api.derivedProblems`): an E1048 there answers each request with that problem, and `keel dev` prints a refresh's E1048 at once, without waiting for the start load that the same unsettled module holds.
