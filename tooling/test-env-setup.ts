// Setup file every Keel vitest run loads (through keelConfig): `CI` leaves each test process's environment before any
// test file loads. Under `CI` a `keel` command runs frozen (k.derived Frozen) and writes no view, deploy file, workflow
// or ledger; the projects a test makes are its own scratch trees, so a command a test starts there runs as on a
// developer's machine, and a case about the frozen run sets `CI` (or `--frozen`, `KEEL_FROZEN`) for that command
// itself. Vitest has read `CI` in its main process already (no `.only`, no new snapshot), which this does not change.
Reflect.deleteProperty(process.env, "CI");
