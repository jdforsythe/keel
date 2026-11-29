---
name: keel-testing
description: "Test and check Keel code: @keel/testing render, renderRoute (stores pages too), fire, settle, find, a11y, focusOrder, sim ctx and net routes, properties, std-statecharts chart, ledger rungs; E170x, E1706, E1719, E1722, E1726, E1730, E1732, E1733, W1733, W1723, E1108"
---

# Testing and correctness

Signatures: `keel docs testing` lists `k.testing`, `k.model`, `k.sim`, `k.prove`, `k.ledger`, `std.statecharts`; a code: `keel docs --for E1704`. `keel test` prints no `console.log`: assert, or run `vitest`.

## Components and routes

Address elements by **id only**; never query the DOM (E1701).

```ts fragment
import { createCtx } from "@keel/ctx";
import { renderRoute } from "@keel/testing";
import { expect, test } from "vitest";
import { routes } from "../modules/todos/routes.ts";

test("adds a todo", async () => {
  const ctx = createCtx({ mode: "sim", seed: 1 });
  ctx.net.route(new URL("/api/*", location.href).href, () => new Response("[]"));
  const r = await renderRoute("todos.list", { routes, params: { listId: "l1" }, ctx });
  await r.fire("todos.add", { type: "click" });
  expect(r.find("todos.count").text).toBe("1 open");
});
```
- `render(Comp, { props, state: [[store, value]], ctx })` renders one component; `renderRoute(id, { routes, params, search, state, ctx, caller })` runs guards and loaders, then renders the chain; `{ url }` replaces `params` and `search`. `r.navigate(todos.href(id, params))` moves on.
- `fire(id, event)`: `click`, `input { value }`, `change { value? }`, `keydown { key }`, `submit`, `focus`, `blur`. A `<Form>` has no id: `submit` at its submit button goes to the form with the button as submitter, as `click` does; elsewhere it is dispatched at the element. It resolves once effects, resources and actions are quiet (no timers), as `await r.settle()` does.
- `keydown` goes to the focused element: an unfocused focusable target is focused first; a container of the focused element passes it on; else E1719. `change { value }` picks a `<select>` option (`input`, `change`); else E1726.
- `find(id)` is `{ id, role, name, text, state, value? }`, never a node; `value` is what an input (not checkbox, radio or file), textarea or select holds. `state(store)` is a value, `state()` every store by id. `a11y()` is the role, name, state tree; `focusOrder()` lists ids in tab order. An unknown id is E1705 (nearest ids listed). A render made in a test, `beforeEach` or `afterEach` is disposed at its end; one in `beforeAll` is yours to `dispose()`.
- Props and `state` parse first (`schema.invalid`). A loader or action naming `stores` runs over the harness `ctx.storage`, one request per navigation or submit: `createApp` on one ctx reads them.
- The harness ctx is sim (seed `KEEL_SEED`, default 1337): `ctx.clock.advance(ms)` moves time, `ctx.net.route(url, handler)` answers requests. A `node` script making a sim ctx writes `import '@keel/ctx/sim'` (E1609); a test's own root is `scope(fn, { detached: true })` (E1208).
- Between tests: `store.snapshot()`, `store.restore(base)` in `afterEach`.
- A page a `node` deployable serves is tested as the build serves it: `const app = await createApp({ topology, routes, ctx }); const t = await renderRoute(id, { routes, app, ctx })`. The page is requested from `app` and resumed, no router; a `<Form>` submit (`await t.fire('fs.save', { type: 'submit' })`, `fs.save` its button) is POSTed to `app` and its answer (a 422 with the values and errors, or a 303's target) replaces the page. Seed server state in `ctx.storage`; `state` or `shell` with `app` is E1722, no `app` W1723.
- A recorded session of such a page replays so, `replay(session, { routes, serve: (ctx) => createApp({ topology, deployable, routes, ctx }), user })` runs guards, loaders and actions in the app over empty sim storage, ignoring the recorded `state`; a guarded page needs `user`, or its redirect is E2003.
- Two users: two harnesses over one `app` and `ctx`, each with `routes: () => import("./webRoutes.ts")` (exports `routes`), so each has its own client modules; read a store by id, `t.state()["shopping.copy"]`. With a table both share client stores (E1720).
- `shell: true` runs the page as in a native shell: `t.documents()` lists what the external browser opened, `t.returnLink(url)` delivers a return link. Without `user`, a shell run sends `GET /__keel/user` at start and after each mount answer: route it to `app.fetch`, or pass `user`.
- `h.requests()` lists what the page sent, `{ method, url, headers }` (header names only), in order: with `app` or `shell` that browser's own, else every fetch on `ctx` while the handle is open. An unrouted, dropped or offline request fails nothing: assert the whole log with `toEqual`. With `identity.ts` a route test passes it, as the built entry does: `import mount from '../identity.ts'`, `renderRoute(id, { routes, mount })`; the router then reads `/__keel/user` (not with `user`) and matches no page under the mount. Without `mount` no read is sent and the test is E1730; `mount` with `app` is E1722.
- A passing `renderRoute` per page runs axe-core, token contrast and reversed focus order and makes `a11y:` claims; E1703, E1804, E1820, E1821 fail it. E1702: role or name differs from the tree's `a11y.json`. Without `artifacts` a render takes it and `tokens.ts`; given, those alone (`{}`: none).

## Properties

```ts
import { s } from "@keel/schema";
import { invariant, store, transaction } from "@keel/store";

export const count = store(s.object({ n: s.int({ min: 0, max: 9 }) }), { n: 0 }, { id: "demo.count" });
invariant(count, (v) => v.n >= 0);
export const inc = transaction(count, "demo.inc", s.object({}), (v) => (v.n < 9 ? { n: v.n + 1 } : v));
```

```ts
import { properties } from "@keel/testing";
import { test } from "vitest";
import { inc } from "../modules/demo/inc.ts";

test("a transaction is deterministic and undoable", async () => {
  await properties(inc, { runs: 100, seed: 7 });
});
```
- `properties(Comp | tx, { runs: 100, seed })`: a component renders without throwing, matches `a11y.json`, has no axe violations and renders equally under one seed. A transaction's output parses, every `invariant(store, fn)` (from `@keel/store`, beside the store) holds, and `undo` restores. A plain-string `id` prop is generated id-shaped. E1704 carries the seed, run and shrunk case (`props`, `payload`, `state` in its `fix`); replay with `KEEL_SEED=<n>`.
- A store factory, `savedStores()`, makes reactive state: run it in `scope(() => undefined, { detached: true }).run` (else E1203, E1208); test defects with `isDefect(v, code)`.
- Every reachable state (`explore`), every state the schemas allow (`prove`), async code under faults (`simulate`): keel-proofs.

## State charts

```ts
import { s } from "@keel/schema";
import { chart, coverage } from "@keel/std-statecharts";
import { explore } from "@keel/testing";
import { expect, test } from "vitest";

export const saveChart = chart("demo.save", {
  data: s.object({ tries: s.int({ min: 0, max: 3 }) }),
  start: { tries: 0 },
  events: { save: s.object({}), failed: s.object({}), saved: s.object({}) },
  guards: { canRetry: (d) => d.tries < 3 },
  actions: { count: (d) => ({ tries: d.tries + 1 }) },
  initial: "idle",
  states: {
    idle: { on: { save: "saving" } },
    saving: { on: { saved: "idle", failed: [{ to: "saving", guard: "canRetry", do: "count" }, { to: "gaveUp" }] } },
    gaveUp: { final: true },
  },
});

test("no state is unreachable or stuck", () => {
  const r = explore(Object.values(saveChart.events));
  expect(r.complete).toBe(true);
  expect(coverage(saveChart, r)).toEqual({ unreached: [], dead: [] });
});
```
A flow with states is a `chart` in a client-safe file; the id is the store id. It compiles to a store and one transaction per event, so `explore(Object.values(c.events))` is its closed form; `properties` covers every event. `keel check` reports E2751-E2755 (all literals, no spreads or computed keys). A format value in `start` or a fixture is `formatLiteral(Instant, '1970-01-01T00:00:00.000Z')` (`@keel/schema`; E1108).

## Ledger rungs

A passing test credits every public export its body, or a helper it calls in its own file or a relative import, names. A component passed to `properties` or `render` only through a probe file is not credited: name it (`render(Chart, ...)`). Rungs, highest held: `example` (a passing test), `probabilistic` (100-run `properties`, `simulate` or fast-check `fc.assert`, literal or imported seed; `fast-check` in `devDependencies` for a plain function), `exhaustive` (`explore` given `from`, `payloads` or `depth`), `proven` (closed `explore`, awaited `prove`, or an `expectTypeOf` test), `monitored` (a transaction run in production: `.keel/monitored.json`, which `keel session monitor <url>` writes). `keel ledger --diff`: E1706 a lower rung than committed or more `unsafe`. `keel test` writes `reports/tests/run.json` (not in git); rungs need it (W1733). A spec clause's item is `<section>#<8 hex of its text>`; a conformance file cites one per header line: `// Spec: <section>, clause "<bullet>"` (inner `"` as `\"`), and any other `// Spec:` line is E1732; two bullets of one section with one text are E1733. A negative type test (`test/<name>.test-d.ts`, `// @ts-expect-error <what must not compile>` lines) is type-checked by `keel check`, never run, gives no rung; its expectations count as `negativeTypes`. `render` types callback props (a missing one does not compile) and schema props `unknown` (they parse at run time), so a negative type test of a schema prop calls the component, `Chart({ ... })`.
