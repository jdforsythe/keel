---
"@keel/testing": patch
"@keel/cli": patch
---

`keel test --e2e` under `CI` works on a project whose compiled views are not committed: the run hands the `ids.json` its build derived to `serve`, which knows those ids without `.keel/ids.json`, and `build(project)` of a copy the test edited runs unfrozen, writing that copy's views and deploy files.
