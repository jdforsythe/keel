# RFC 0259: Node 24 is the supported floor

Status: draft. The operator's decision of 2026-11-28: CI runs Node 24, and Node 24 is the one supported floor. CI, the gate and its slow container already run Node 24; what this RFC changes is the floor that specs, conformance and generated projects state.

## Problem
Keel states three floors. The repository's packages say `engines.node` `>=22.13` (root, `@keel/cli`, `@keel/compiler`, `@keel/std-db`, `@keel/std-postgres`, `@keel/std-tokens`). A created project says `>=22.15`, and `createPlan` refuses an older Node with E1362 (k.create). A `'sqlite'` deployable refuses a Node older than 22.13 with E1560 (k.deploy, std.db). The generated Dockerfile builds on `node:22-slim` and the generated CI workflow pins Node 22 (k.deploy, k.shell). The machine Keel is built on runs Node 24, and CI now does too, so Node 22 is a version no run of Keel proves.

## Proposal
One floor, Node 24, stated once per place that states one:
- every `engines.node` Keel writes or ships is `>=24`: the repository's manifests, `@keel/create-app`'s, and the app `createPlan` writes (`packages/scaffold/src/templates/packageJson.ts`);
- E1362 is a Node older than 24: `Node <version> is older than 24; install Node 24 or later` (`createPlan`'s `older` compares the major alone); its explanation in `packages/check/src/internal/EXPLANATIONS.ts` follows;
- E1560 for `'sqlite'` is a Node older than 24: `storage 'sqlite' needs Node 24 or newer; this is <version>` (`packages/server/src/internal/start.ts`);
- the generated Dockerfile's base is `node:24-slim@sha256:873f586f3794f52281bd039bf02c048a0be08fde619338f9941bad1eb6b34530` (the multi-platform index digest of 2026-11-28; ADR-0078), and every committed `deploy/*/Dockerfile` is regenerated;
- the generated CI workflow (`packages/scaffold/src/internal/managerOf.ts`) pins `node-version: 24`;
- the evaluator bootstrap's wait for WebAssembly work a lazy global starts (`EVALUATOR_BOOTSTRAP.ts`, the undici parser on Node 22) is removed: on Node 24 `evaluate-lazy-globals.test.ts` passes without it, five runs of five on macOS and on Linux (`node:24`, 4 CPUs);
- prose that names Node 22 (READMEs, skills and their copies, `docs/guide/build-golden-1.md`, `docs/prd/00-factory.md`, `formatDuration`'s comment, the compiler README's built-in list) says Node 24.

## Alternatives
- Keep 22.13 and 22.15 as floors while CI runs 24: two floors no run proves. Rejected by the operator.
- A floor of `>=24.x` for a later minor: nothing Keel uses needs one; `>=24` until something does.

## Spec diff
- k.create Versions and Rules: `>=22.15` to `>=24`; E1362 "Node older than 24 (fix: install Node 24 or later)"; clause "`createPlan` given Node 22.14.0" to "given Node 23.11.0"; the user agents of its clauses `node/v24.0.0`.
- k.deploy: the Dockerfile `node:24-slim` by digest; Rules E1560 "`'sqlite'` runs on a Node older than 24".
- k.shell CI: "checkout, pnpm, Node 24".
- k.evaluator Below the views: "on Node 24, reach the network".
- std.db: `sqlite(url)` uses `node:sqlite` (Node 24 or later).

## Conformance diff
- `packages/scaffold/conformance/create-plan.test.ts`, `create-plan-support.ts`, `create-manager-yarnrc-library.test.ts`, `create-yarn-gitignore.test.ts`, `scaffold-needs-support.ts`: the floor `>=24`, E1362 below 24 (the property's `older` is `maj < 24`), the user agents `node/v24.0.0`.
- `packages/scaffold/conformance/dockerfile-storage.test.ts`, `project-deploy-files.test.ts`, `topology-deploy-files.test.ts`: `node:24-slim`.
- `packages/create-app/conformance/create-bin.test.ts`, `create-bin-support.ts`: `>=24`, `node/v24.0.0`.
- `packages/cli/conformance/command-form-*.test.ts`, `build-target-e1574.test.ts`, `shell-e1574-no-server.test.ts`: the user agents `node/v24.0.0` (no assertion changes).
- `packages/testing/conformance/e2e-support.ts`, `packages/ctx/conformance/sync-real-online.test.ts`: comments.

## Migration
None (no release yet).

## Token impact
None.
