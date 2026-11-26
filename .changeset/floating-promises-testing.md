---
"@keel/testing": patch
---

`renderRoute` with a shell awaits the launch report with its first settle, so a failed one fails the render; a document navigation's failed load is raised at the next check whatever step failed.
