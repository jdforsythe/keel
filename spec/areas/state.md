# state
| id | holds |
|-|-|
| k.reactive | `signal`, `computed`, `effect`, `resource`, dependency rules E1201, E1202 |
| k.task | `task(ctx, work)`: browser work a scope owns, where it runs, E1209 |
| k.store | ids and invariants, view stores, log meta and limit |
| k.ctx | `ctx`: clock, random, net, and `observe` for kernel events |
| k.owner | who creates and ends a ctx, `createCtx` with a signal |
| k.errors | `Result` values, throws, catches, the three layers |
| k.fallbacks | `Boundary`, its fallback and `data.at`, `Handler` |
| k.failures | each failure read or reported: layers, sinks, reading, E1453 |
| k.floating | the forms `keel check` reports, E1456 |
| k.stored | places, reads, used functions |
| k.given | lost types, parameters, containers |
| k.attempt | `attempt(fn, expect)`, `err`, causes, throwing built-ins, E1457, E1458 |
| k.defects | `defect`, its literal message, data and cause, E1455 |
| k.shared | what a request may write, E1256 |
| k.expect | made errors, `keelError`, E1460 |
| k.supervise | code that runs other code and survives its throws, E1461 |
| std.statecharts | flat charts compiled to a store and transactions, E2751 to E2755 |
| std.geo | `geo` capability with a seeded simulation |
