---
"@keel/compiler": patch
"@keel/cli": patch
---

`keel dev` tells the Vite plugin before it listens that it derives `routes.json` itself (`api.ownRoutes`): the plugin's start evaluates the tokens alone, and an edit to a file only the routes read starts no second evaluation in the plugin. The inspect document's `routes` is empty until the first derivation arrives.
