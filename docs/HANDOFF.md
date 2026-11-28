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
  - state: Read the plan's `## Next action` and its last five checkpoints first. Landed on the main line in the session of 2026-11-27 and 28: RFC 0249 (themes), RFC 0242 (defects and module roots), RFC 0239 (twelve stdlib packages on the library format: 23 of 26), RFC 0255 (the evaluator), the local gate's tooling, CI's shard plan from measured times (eight shards), and a fix lane for CI after RFC 0255. CI was last green on f40c92056 (before RFC 0255); the push that carries `lane-linux-eval` is the one to read.
  - the operator's direction (2026-11-27): close and land what is open before opening anything new; mark `tasks/p1/TODO.md` as lines land.
  - lanes, each state as of this handoff (an agent of an earlier session cannot be resumed: read the lane's `git log` and `git status --short`, then brief a finisher from the plan's latest checkpoint for it):
      lane-gate12 (RFC 0245 unread failures and stray rejections, with `lane-owed` merged in; `.worktrees/gate12`, clean): built, swept through every app and std package, conformance complete, budgets re-based. Next: merge the main line (it gained `lane-linux-eval`), then the whole runs and the ledger by the plan's checkpoint 307, then the orchestrator merges, checks, pushes.
      lane-r-boundary (RFC 0251 the server and browser boundary; `.worktrees/r-boundary`): the main line merged in, the four meeting points with RFC 0255 settled, every app and example passing `keel check`; a builder is on the RFC's steps 6 to 10 and what they unblock. After it: a conformance pass on disputes, an integrator, the Linux container proof if a step changes how a process is spawned.
      lane-r-sessions (RFC 0248): built, conformance complete; next in the chain after RFC 0251.
      lane-r-motion (RFC 0252) and lane-r-device (RFC 0256): written, not built.
      finished and safe to remove after a look: lane-gate4 to lane-gate11, lane-r-defect, lane-r-fresh, lane-std-formats, lane-server-up (superseded by lane-gate12), lane-owed, lane-linux-eval, lane-gate-tooling, lane-r-e2e, lane-r-create, lane-r-themes, lane-r-look, lane-r-map, lane-testing-fixes, lane-time-gaps, lane-tooling-fixes, lane-lib-installed, `.worktrees/verify`.
  - owed and not started: one whole `pnpm gate` as proof of the mended gate tooling; local whole runs on CI's Node (this machine runs Node 24 with no `CI` set, CI runs Node 22 with `CI=true`: both CI failures after RFC 0255 passed here for that reason); `pnpm check` to run `evidence:report --check` (the operator's call; the check reads untracked reports, so it is exact only in a clean checkout); the inspector e2e case that fails under load (`packages/testing/conformance/e2e-inspector.test.ts:115`); the create-app kill-sweep case under load; the ten slowest cli conformance files to split (`library-ledger` 882 s on CI first); a cancelled CI shard prints no `cut` lines; a fixture in the e2e pages that parks a promise in an array nothing reads; the six-route-table bundling in the dev plugin; `topology` out of `@keel/server`; RFC 0256 conformance and build, RFC 0257, RFC 0258, RFC 0252 conformance; a `keel-proofs` skill.
  - how an RFC is built here: writer, conformance-writer from the spec text alone, builder, conformance-writer on disputes, a reviewer who tries to break it as a persona (`tasks/p1/personas.md`), an integrator through a gate worktree. Rules in `tasks/0963-to-p1/briefs/README.md`, and from this session: only the conformance-writer edits `packages/*/conformance/**`, formatting included; a ledger is regenerated only from whole runs at its commit with run reports cleared first; a lane that changes how a process is spawned is proven in the gate's Linux container before its merge; one lane lands at a time and the next merges the main line once, after it; a fresh, narrowly briefed agent is cheaper than resuming one with a large context; agents keep scratch scripts in their worktree or the job's tmp folder and never run a script found in `/tmp`; an agent never kills a process it did not spawn.
  - how the orchestrator works: up to five opus subagents and seven in all, fewer when lanes are landing; replies to the operator are at most two sentences per event (CLAUDE.md rule 12); decisions recorded and standing unless the operator objects; the orchestrator re-bases byte budgets at a lane's merge; podcast requests as the memory says.
blockers: none.
needs a person: (1) the licence for published packages; (2) whether `pnpm check` runs `evidence:report --check` (recommended: yes); (3) decisions of this session that change what an author writes stand unless reversed: D252 (dev store ids carried only within a file), D256 (an unclaimed throw in a handler reaches the Boundary with its own message; the operator's choice), RFC 0245's D41 to D46 (`if (!r.ok) return` is refused; a script imports `@keel/ctx/sim`), `keel dev` loading the server's modules at start (an app whose identity module needs configuration exits at start without it), RFC 0251's grants for `node:` capabilities of std-postgres, std-tokens and std-db; the token budget `docs.for` raised from 400 to 430.
last updated: 2026-11-28
```

## Reading on resume
Read this file and the active plan, then act. Do not read `tasks/0338-s8-reach/PLAN.md`, `tasks/BACKLOG.md`, `spec/` or `docs/rfc/` whole: the active plan says how to fetch one decision, one backlog line or one section. Subagents read what their step needs.

## Running things for a person
`pnpm --filter golden-2 dev` serves golden-2 with a dev sign-in fixture (port 5173; never port 8080). A built app: `pnpm --filter golden-<n> build`, then `dist/api/server.mjs` with `PORT`, `KEEL_SECRET` and, for golden-2, `BETTER_AUTH_SECRET`.

subject: tasks/
