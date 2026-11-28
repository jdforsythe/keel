# Plans for the next session

Four plans, each ending in steps a fresh agent can be briefed from. Nothing here was built or run as a suite.

## 1. Landing RFC 0248 (sessions)

`lane-r-sessions` (`.worktrees/r-sessions`, c96ed2e1c) and the main line share the base 77e353198. The lane changes 748 files (346 under `packages/std-sessions`). A dry merge with the main line reports 71 content conflicts and 16 modify/delete conflicts.

Conflicts by kind:

- Generated, take the main line (deleted there, modified in the lane): the `.keel/deps.json`, `std.json`, `routes.json` and `ids.json` of golden-1, golden-2, household and sessions (16). Regenerate with `keel check`, then `keel test`. `tooling/ledger/evidence.json` and the ledger: regenerate from whole runs by the plan's method.
- Skills and docs, keep both intents: three `.claude/skills/*/SKILL.md`, three `packages/cli/skills/*/SKILL.md`, `docs/OUTPUT.md`, `docs/guide/build-golden-1.md`, `apps/sessions/README.md`, `packages/check/README.md`, and about 15 spec files (`k.cli`, `k.hosting`, `k.library`, `k.module`, `k.security`, `k.server`, `k.store`, `std.sessions`, `std.postgres`, `std.tauri`, and others). Run `pnpm spec <id>` on the result: each clause appears once.
- Rules, the real work: `packages/check/src` (`index.ts`, `KERNEL_RULES.ts`, `EXPLANATIONS.ts`, `PIPELINE_CODES.ts`, `libraryLedgers.ts`; the lane adds rule text, the main line adds E1451 to E1458, E1175, E1763, E1168, E1172), `packages/cli/src/internal` (12 files), `packages/server/src` (4), `packages/router/src` (4), `packages/compiler/src` (3), `std-postgres`, `store`. Keep both sides' rules; the budgets file keeps the larger value.
- Tests of the lane that the main line also edited: `apps/sessions/test/homeRecording.test.ts`, `packages/std-sessions/test/*`, `packages/store/test/storeReads.test.ts`. Conformance files conflict in `check/conformance/fix-diffs.test.ts` and `cli/conformance/mcp-input-schema-equals-json-schema.test.ts`: take the main line's and re-apply the lane's lines only through the conformance-writer.

Source files of the lane that will trip the new rules (grep of `packages/std-sessions/src`, outside `unsafe/`):

- E1453 and E1456 (unread failures, stray rejections): `Promise.reject` at `group/internal/startRealm.server.ts:152`; `.then(` on promises at `startRealm.server.ts:103,168`, `folderWrite.server.ts:61,137`, `monitor.server.ts:28`, `httpsWrite.server.ts:44`, `postgresInsertCheck.server.ts:26`, `projectHost.server.ts:38`; `new Promise(... reject)` in `projectServer`, `startRealm`, `userRealm`.
- `if (!r.ok) return` (refused, RFC 0245 D41): `startRealm.server.ts:77,87`, `userRealm.server.ts:73,99`. The `return raise(...)` forms in `openGroup.server.ts:68,73,103` and `userRealm.server.ts:39` need the one `defect(message, { code, data, cause })` form (RFC 0242).
- One-argument `attempt(` (E1451): `internal/recording.ts:201` and the `attempt(() => ...)` calls above need an `expect`.
- E1763 (globals by surface): `process.env` in `monitor.server.ts`, `s3Archive`, `httpsArchive`, `postgresArchive`; `globalThis` in `group/internal/installDom.ts`; `actionBin.server.ts` uses `process.stdout`. No `navigator.` and no top-level `scope(`.
- E1168 and E1172 (grants): `node:fs`, `node:worker_threads`, `node:child_process`, `node:crypto`, `node:module`, `node:url` imports need grants. E1175: `oxc-parser`, `vite`, `happy-dom` are in `dependencies`; confirm every import is declared.

Which `std-sessions` is ahead: neither contains the other. Both lanes branch from 77e353198. `lane-r-boundary` changed the older package (199 files, 3,091 insertions: `.schema.ts` and `.server.ts` renames, `defect`, grants, E1763 fixes); `lane-r-sessions` rewrote it (346 files). The two differ in 159 files of `src`. The sessions lane is ahead in features and the boundary lane in rules. Meet by this order: RFC 0251 lands first; then the sessions lane merges the main line, takes its own `std-sessions` wholesale, and re-applies the boundary lane's delta (`git diff 77e353198 <boundary-head-after-landing> -- packages/std-sessions`, minus the files the lane replaced) by hand.

Steps:

1. Wait for RFC 0251 on the main line. Brief a builder in `.worktrees/r-sessions`; owns the lane's files, not `packages/*/conformance/**`.
2. `git merge jdforsythe/test-impl`; resolve generated files, docs and specs as above. Commit the merge alone.
3. Port rules into `std-sessions` and `apps/sessions` from the grep list; apply the boundary delta. Proof: `keel check` clean in the package folder and in `apps/sessions`.
4. Conformance disputes go to the conformance-writer with file:line and the spec sentence.
5. Run the package suites one at a time (`pnpm test` in `packages/std-sessions`, `packages/store`, `packages/check`, `packages/cli` is the integrator's), `keel test` in each app, `pnpm check --quiet`.
6. Report: commits, each command's last `ok` or `fail` line, rules the lane's code tripped, budgets re-based, `ledger-fresh` rows.

## 2. The cli suite's time on CI

`@keel/cli` runs as six parts of `tooling/ci-shards.json` (`SPLIT` in `tooling/ci-plan.ts`). Files are dealt whole, heaviest first to the lightest part, so the 882 s file sets the floor of its part. A new file has no recorded time: it takes the mean of the package's recorded files. `node tooling/ci-shards.mjs --refresh <run-id>` records new times; `--verify` runs in CI. Splitting a file therefore needs a refresh after one CI run, and the plan deals the pieces apart by itself.

`conformance/surface-normal-sources.test.ts` (308 s) is in the shard file but not in the tree; `surface-normal-base.test.ts` (47 s) is the nearest file. The next refresh drops the entry.

Each spawn is `spawnSync(node bin.ts ...)` through `compat-support.ts` `keel()`; every case builds its own temp project with `materialize`. None runs a command at collection time except `built-output-verified` (five top-level `build(...)` helpers, run inside tests; no `beforeAll`).

| File | Tests | Spawns | Finding and change |
| --- | --- | --- | --- |
| `library-ledger` 882 s | 53 | about 70 call sites, seven `fc.assert` with 3 to 12 runs each: an estimated 150 to 200 `keel check` or `keel ledger` spawns | One fixture per run, none shared. Split into three files by clause group (E1162 shape, ledger records, bytes and bounds) and cut nothing. Cheaper: the E1162 shape cases take one project holding several libraries and one `check`. |
| `library-pack-refusals` 417 s | 41 | 36 `pack`, each clone plus check, test and ledger of a library | Already shares one scaffold and one packed copy. The cost is each `pack` running the library's whole test step. Split by describe into `kind`/`package`, `check`/`test`, `ledger` files; a refusal decided before the test step could run on a library whose suite is one trivial case. |
| `library-pack` 322 s | 34 | 18 `pack` plus 14 `keel` | Shares a scaffold; the round-trip block builds and installs per case. Split the round trip (lines 599 on) into its own file. |
| `library-entries-e1815-cli` 286 s | 6 | 7 (`check` and `build`) | Few cases, long ones: one property loop builds per generated input. Reduce nothing; give the property its own file. |
| `test/appArtifactsFresh` 140 s | 4 | 4: `check --frozen` and a whole `keel test --frozen`, for golden-1 and sessions | The test spawn costs about 17 s alone; split by app (two files) so two workers run them. |
| `library-pack-repeat` 140 s | 2 | 1 scaffold, 1 pack, 20 `pack --frozen` | Ten identical runs by design. Split the scaffolded half and the example half into two files. |
| `check-cache` 138 s | 12 | 12 | Cold then warm per case; share one project per describe where the cases only read. |
| `built-output-verified` 136 s | 16 | 15 builds | Each case needs its own tree (`build(fixture)`); split by the five `k.gamut` groups. |

Steps: (1) the orchestrator runs `git log` and one `--refresh` after the next green CI to get current times; (2) brief the conformance-writer once per file, from the spec clauses the file cites, to split along the groups above with no change to an assertion, and to keep each piece under 200 s; (3) it proves each piece with `pnpm vitest run <file>` in `packages/cli`, one at a time; (4) it reports file names, case counts before and after (equal), and the pieces' times.

## 3. Two flaky cases

### `packages/testing/conformance/e2e-inspector.test.ts:115`

The case runs the built `apps/inspector` and sends it `?url=` targets. It asserts that a closed port, a 302 and a body that is no inspect document give one failure text (`no inspect document at <origin>`) once the origin and 16-digit hex runs are removed: `new Set(texts)` has `size` 1. It cites k.contract Local routes (the page is `local: true`) and RFC 0244; the failure text clause is the app's own rule, not a ledger clause.

Race: `closed.dispose()` frees a port, then two `answer()` servers bind port 0 at once. A closed port may be taken by `redirecting` or `plain`, or by another process, in the gap before the inspector asks. All failures map to one `Unreachable` (`loadInspect.server.ts`), so a reused port alone does not change the text; what differs under load is the page. Hypothesis: under load the inspector's fetch or the page render gives a different failure (a timeout path, a 5xx page, or the stand-in's request log changing the text), and the assertion prints only the count.

Confirm: change the assertion to carry `texts` in its message and run it under `nice`d CPU load of about 50; the differing text names the cause. Fix in the build if the page differs (one answer for every failure, a bound in `service` not tied to load); fix in the conformance-writer's change if only the port is shared (keep `closed` bound but not disposed, or a closed server that refuses with `server.close()` after `listen` on a port no other `answer` is given).

### `packages/create-app/conformance/create-folder-marker-kill-sweep.test.ts:126`

The `--existing` case kills `keel-create` with SIGKILL once `.keel-create` exists and N further entries exist, then expects the marker to list paths (`paths.length > 0`). It cites k.create-folder, the clause on `kill -9` at any moment of the writes.

Race: `writePlan.ts` `createMarker` calls `writeFileSync(target, text, { flag: "wx" })`, which is `open(O_CREAT|O_EXCL)` and then `write`. The test polls `existsSync` every 1 ms (`waitForWrites`, stage 0 means no further entries) and kills at once. Under load the child is descheduled between the two calls, the parent sees the empty file, and the kill leaves a zero-byte marker. The comment on `createMarker` says it is never empty; at the syscall level it can be.

Hypothesis fix in the build (preferred, it makes the spec's guarantee true): write the text to a temporary name in the folder and `renameSync` it to `.keel-create`, so the marker appears whole or not at all (the temporary name is an entry, so the folder's cleanup lists it or it lives outside the folder). Test-side: the case may treat an empty marker as "died before it wrote the marker", which its header already says is not judged.

Confirm: add the marker's size to `where`, or run the case at stage 0 with `nice -n 19` CPU hogs: a failure with a size of 0 proves it.

Steps for each: (1) a builder writes the instrumented message in a scratch copy and reproduces under load while `uptime` shows one run per agent; (2) the conformance-writer changes the assertion; (3) the builder changes `writePlan.ts` and proves it with `pnpm vitest run <file>` ten times; (4) report the failing size or text.

## 4. Local runs that match CI

What exists. CI pins `node-version: 22` once, in `tooling/ci.source.json`; the generated `ci.yml` copies it. Root `package.json` states `engines.node ">=22.13"` and `packageManager pnpm@11.17.0`; there is no `.nvmrc`, `.node-version`, volta or mise file. `pnpm gate` already reads the source's major (`nodeMajor`), finds the newest `v22.*` under `~/.nvm/versions/node`, puts it first on `PATH`, sets `CI=true` and `GITHUB_ACTIONS=true`, then runs `versionCheck`, which compares `node --version` and `pnpm --version` with the source's setup (a bare major matches any release of it; pnpm against the `packageManager` pin) and ends the run on a mismatch. So the gate is covered when nvm holds Node 22. What is not covered: plain `pnpm check` and `pnpm test` (Node 24, `CI` unset), and an integrator's whole run, which does not go through the gate.

Options (operator's call):

- A. Smallest: add `.nvmrc` holding `22` and change `engines.node` to `>=22.13 <23`. A person or agent with nvm runs `nvm use`; pnpm warns on an engine mismatch (`engine-strict=true` in `.npmrc` makes it refuse). The Node major then has two statements (`ci.source.json` and `.nvmrc`); `generate.mjs --check` can assert they agree.
- B. One statement: `pnpm check` gains a first step, `node tooling/toolchain.mjs`, which reads the major from `ci.source.json` and refuses (a `fail` line, exit 1) when `process.version` has another major, naming the nvm path. For the tests, `pnpm test` refuses when `CI` is unset only if asked: set `CI=true` in the root `test` script, and in `tooling/turbo.mjs`'s environment, as the gate sets it.
- C. Run whole suites only through the gate: `pnpm gate --only test-shard` (or the eight shards in the container) for an integrator's whole run. Nothing changes for day-to-day runs; the proof is the CI's own environment.

Recommendation: B for `pnpm check`, with `ci.source.json` the only home of the number, plus C for any whole run before a push. Both reuse `nodeMajor` and `versionCheck`. A adds a second place for the number.

What `pnpm check` should refuse: a Node major other than the source's; a `pnpm` other than the `packageManager` pin; nothing about `CI`, since a check run is no CI run (the tests set it).

Cost of one whole `pnpm gate` proof run, from the plan's numbers: `ci-shards.json` holds 9,400 s of hosted-runner test time (4,543 s of packages plus 8,679 s of cli files times the 0.56 parallel factor), 1,175 s per shard across eight. The gate's `slow-shards` runs three shards at once in a 2-CPU container: about 9,400 / 3, roughly 52 minutes. Add the fast jobs (the doc's own example line shows `check` at 912 s) and docker pulls: expect 70 to 90 minutes, on a quiet machine, one run at a time.

Steps:

1. Operator picks A, B or C (or B plus C).
2. A builder in a worktree adds `tooling/toolchain.mjs` (reading `tooling/ci.source.json`), a test file `tooling/toolchain.test.mjs` for a matching and a mismatching major, the call in `package.json` `check`, and one paragraph in `docs/GATE.md`. Owned files: those four.
3. Proof: `node tooling/toolchain.mjs` under Node 22 prints `ok`, under 24 prints one `fail` line; `node tooling/voice-lint.mjs`, `node tooling/format-check.mjs`, `node tooling/docs-freshness.mjs`.
4. Report: the command lines proved, and whether `nvm` holds 22 on this machine.
