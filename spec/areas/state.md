# state
| id | holds |
|-|-|
| k.reactive | `signal`, `computed`, `effect`, `resource`, dependency rules E1201 and E1202 |
| k.task | `task(ctx, work)`: browser work a scope owns, where it runs, E1209 |
| k.store | stores, transactions, ids and invariants, view stores, log meta and limit |
| k.ctx | `ctx` capabilities: clock, random, net, and `observe` for kernel events |
| k.owner | who creates and ends a ctx, `createCtx` with a signal |
| k.errors | `Result` values for expected failures, `KeelError` and error boundaries |
| k.failures | every failure read or reported: the layers, sinks, reading, E1453 |
| k.floating | the floating-promise forms `keel check` reports, E1456 |
| std.statecharts | flat state charts compiled to a store and transactions, E2751 to E2755 |
| std.geo | `geo` capability with a seeded simulation |
