# Handoff (living)

Updated by `/handoff`. Read first on every fresh start. It holds the present state only; the git log and each task's `PLAN.md` hold the story.

```
health: pnpm check && pnpm test
active:
  - task: 0963-to-p1
    plan: tasks/0963-to-p1/PLAN.md
    list: tasks/p1/TODO.md (the road to public)
    branch: jdforsythe/test-impl
    worktree: this Orca worktree (test-impl); pull request 4 into master at https://github.com/jdforsythe/keel (public)
  - state: Read the plan's `## Next action` and checkpoint 359 first, then `tasks/0963-to-p1/briefs/next-session.md`. Landed on the main line in the session of 2026-11-27 and 28: RFC 0249 (themes), RFC 0242 (defects and module roots), RFC 0239 (twelve stdlib packages on the library format: 23 of 26), RFC 0255 (the evaluator), RFC 0245 (unread failures and stray rejections), the local gate's tooling, CI's shard plan from measured times (thirteen shards), CI and the gate on Node 24, and three fix lanes for CI. CI was last green on f40c92056 (before RFC 0255); the run on the pushed head is the one to read: every cause known at the handoff is fixed in it.
  - the operator's direction (2026-11-27): close and land what is open before opening anything new; mark `tasks/p1/TODO.md` as lines land.
  - lanes, each state as of this handoff (an agent of an earlier session cannot be resumed: read the lane's `git log` and `git status --short`, then brief a finisher from the plan's latest checkpoint for it):
      lane-r-boundary (RFC 0251 the server and browser boundary; `.worktrees/r-boundary`, head 819fd8e79, clean): all ten steps built, every app and example passing `keel check` and `keel build`, the cli conformance fixtures re-based (27 cases in 13 files left, each on the builder's list in the plan's checkpoint 359), seven package suites green. Next: that list; five spec conflicts; eight byte budgets; merge the main line in (RFC 0245's rules, Node 24, the dev changes); whole runs on Node 24; the gate's Linux container proof (its step 7 changed how the prerender child is spawned); the ledger by checkpoint 307; the merge.
      lane-r-sessions (RFC 0248): built, conformance complete; next in the chain after RFC 0251.
      lane-r-motion (RFC 0252): written, conformance written (6a097f399), not built. lane-r-device (RFC 0256): written, not built. lane-r-head (RFC 0257 the head API, 13d0c425b) and lane-r-images (RFC 0258 images, fb878065c): written, each with questions for the operator (the plan's checkpoint 358); they merge after RFC 0251 and RFC 0256.
      finished and safe to remove after a look: lane-gate4 to lane-gate12, lane-r-defect, lane-r-fresh, lane-std-formats, lane-server-up, lane-owed, lane-gate-tooling, lane-r-e2e, lane-r-create, lane-r-themes, lane-r-look, lane-r-map, lane-testing-fixes, lane-time-gaps, lane-tooling-fixes, lane-lib-installed, `.worktrees/verify`.
  - owed and not started: RFC 0259 (the Node 24 floor: `engines >=24`, the scaffolded project, refusal texts, spec and conformance; written, waits for the operator's go); one whole `pnpm gate` as proof of the mended gate tooling; `pnpm check` to run `evidence:report --check` (the operator's call; the check reads untracked reports, so it is exact only in a clean checkout); the inspector e2e case that fails under load (`packages/testing/conformance/e2e-inspector.test.ts:115`); the create-app kill-sweep marker (written by `open` then `write`: a kill can leave it empty); one `evaluator-dev-refresh` failure at 2 CPUs; the slowest cli conformance files to split (`library-ledger` first; `tasks/0963-to-p1/briefs/next-session.md`); std's rule packs and the rules host (RFC 0251 section 22); a fixture in the e2e pages that parks a promise in an array nothing reads; two std-offline properties that wait a fixed count of microtask turns; `topology` out of `@keel/server`; RFC 0256 conformance and build; conformance for RFC 0257 and RFC 0258; a `keel-proofs` skill.
  - how an RFC is built here: writer, conformance-writer from the spec text alone, builder, conformance-writer on disputes, a reviewer who tries to break it as a persona (`tasks/p1/personas.md`), an integrator through a gate worktree. Rules in `tasks/0963-to-p1/briefs/README.md`, and from this session: only the conformance-writer edits `packages/*/conformance/**`, formatting included; a ledger is regenerated only from whole runs at its commit with run reports cleared first; a lane that changes how a process is spawned is proven in the gate's Linux container before its merge; one lane lands at a time and the next merges the main line once, after it; a fresh, narrowly briefed agent is cheaper than resuming one with a large context; the process rule and Node 24 (CLAUDE.md rules 13 and 14) go in every brief; the orchestrator looks for leftover processes when an agent finishes.
  - how the orchestrator works: up to five opus subagents and seven in all, fewer when lanes are landing; replies to the operator are at most two sentences per event (CLAUDE.md rule 12); decisions recorded and standing unless the operator objects; the orchestrator re-bases byte budgets at a lane's merge; podcast requests as the memory says.
blockers: none.
needs a person: (1) a go on RFC 0259 (the Node 24 floor; the decision is made, the bulk edit was refused by the permission system); (2) the questions of RFC 0257 and RFC 0258 (the plan's checkpoint 358; each has a recommendation); (3) whether `pnpm check` runs `evidence:report --check` (recommended: yes); (4) the licence for published packages; (5) decisions of this session that change what an author writes stand unless reversed: D252 (dev store ids carried only within a file), D256 (an unclaimed throw in a handler reaches the Boundary with its own message), D257 (Node 24 everywhere), RFC 0245's D41 to D46 (`if (!r.ok) return` is refused; a script imports `@keel/ctx/sim`), `keel dev` loading the server's modules at start, RFC 0251's declared packages and grants; the token budget `docs.for` raised from 400 to 430.
last updated: 2026-11-28
```

## Reading on resume
Read this file and the active plan, then act. Do not read `tasks/0338-s8-reach/PLAN.md`, `tasks/BACKLOG.md`, `spec/` or `docs/rfc/` whole: the active plan says how to fetch one decision, one backlog line or one section. Subagents read what their step needs.

## Running things for a person
`pnpm --filter golden-2 dev` serves golden-2 with a dev sign-in fixture (port 5173; never port 8080). A built app: `pnpm --filter golden-<n> build`, then `dist/api/server.mjs` with `PORT`, `KEEL_SECRET` and, for golden-2, `BETTER_AUTH_SECRET`.

subject: tasks/
