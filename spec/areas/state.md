# state
| id | holds |
|-|-|
| k.reactive | `signal`, `computed`, `effect`, `resource`, dependency rules E1201 and E1202 |
| k.task | `task(ctx, work)`: browser work a scope owns, where it runs, E1209 |
| k.store | stores, transactions, ids and invariants, view stores, log meta and limit |
| k.ctx | `ctx` capabilities: clock, random, net, and `observe` for kernel events |
| k.owner | who creates and ends a ctx, `createCtx` with a signal |
| k.errors | `Result` values, throws and catches, the three layers |
| k.fallbacks | `Boundary`, its fallback and `data.at`, `Handler` |
| k.failures | every failure read or reported: the layers, sinks, reading, E1453 |
| k.floating | the floating-promise forms `keel check` reports, E1456 |
| k.stored | a stored promise or `Result`: places, what reads one, used functions |
| k.given | a promise or `Result` handed on: a lost type, parameters, containers |
| k.attempt | `attempt(fn, expect)`, `err`, causes, throwing built-ins, E1457, E1458 |
| k.defects | `defect`, its literal message, data and cause, E1455 |
| k.shared | module state on a server: what a request may write, E1256 |
| k.expect | what `expect` claims and an error carries, made errors, `keelError`, E1460 |
| k.supervise | `supervise`: code that runs other code and survives its throws, E1461 |
| std.statecharts | flat state charts compiled to a store and transactions, E2751 to E2755 |
| std.geo | `geo` capability with a seeded simulation |
