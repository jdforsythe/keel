---
name: keel-testing
description: "Test and check Keel code: @keel/testing render, renderRoute (stores pages too), fire, settle, find, a11y, focusOrder, sim ctx and net routes, properties, std-statecharts chart, ledger rungs; E170x, E1706, E1719, E1722, E1726, E1730, E1732, E1733, W1733, W1723"
---

# Testing and correctness

Signatures: `keel docs testing` lists `k.testing`, `k.ledger`, `std.statecharts`; a code: `keel docs --for E1704`. `explore`, `prove`, `simulate`: keel-proofs. `keel test` prints no `console.log`: assert, or run `vitest`.

## Components and routes

Address elements by **id only**; never query the DOM (E1701).

```ts fragment
import { createCtx } from "@keel/ctx";
import { renderRoute } from "@keel/testing";
import { expect, test } from "vitest";
import { routes } from "../modules/todos/routes.ts";

test("adds a todo", async () => {
  const ctx = createCtx({ mode: "sim", seed: 1 });
  ctx.net.route(new URL("/api/*", location.href).href, async () => {
    await ctx.clock.after(100);
    return new Response("[]");
  });
  const r = await renderRoute("todos.list", { routes, params: { listId: "l1" }, ctx });
  ctx.clock.advance(100);
  await r.settle();
  await r.fire("todos.add", { type: "click" });
  expect(r.find("todos.count").text).toBe("1 open");
});
```
- `render(Comp, { props, state: [[store, value]], ctx })` renders one component; `renderRoute(id, { routes, params, search, state, ctx, caller })` runs guards and loaders, then renders the chain; `{ url }` replaces `params` and `search`.
- `renderRoute`, `r.navigate(todos.href(id, params))` and `fire` resolve once effects, resources and actions are quiet. A change with no event (an answer waiting on the sim clock, after `ctx.clock.advance(ms)`) shows after `await r.settle()`: the same loop, no timers.
- `fire(id, event)`: `click`, `input { value }`, `change { value? }`, `keydown { key }`, `submit`, `focus`, `blur`. A `<Form>` is submitted at its submit button (`submit` or `click`).
- `keydown` goes to the focused element: an unfocused focusable target is focused first; a container of the focused element passes it on; else E1719. `change { value }` picks a `<select>` option; else E1726.
- `find(id)` is `{ id, role, name, text, state, value? }`, never a node; `value` an input's, textarea's or select's. `state(store)` is a value, `state()` every store by id; `a11y()` the role, name, state tree; `focusOrder()` ids in tab order. An unknown id is E1705. A render ends with its test or hook; `dispose()` one from `beforeAll`.
- Props and `state` parse first (`schema.invalid`). A loader or action naming `stores` runs over `ctx.storage`, one request per navigation or submit; `createApp` on one ctx reads them.
- The harness ctx is sim (seed `KEEL_SEED`, default 1337): `ctx.clock.advance(ms)` moves time, `ctx.net.route(url, handler)` answers requests. A `node` script making a sim ctx imports `'@keel/ctx/sim'` (E1609). Between tests: `store.snapshot()`, then `store.restore(base)` in `afterEach`.
- A page a `node` deployable serves is tested as built: `renderRoute(id, { routes, app, ctx })`, `app` from `await createApp({ topology, routes, ctx })`. A `<Form>` submit is POSTed to `app`; its answer (a 422, or a 303's target) replaces the page. Seed server state in `ctx.storage`; `state` or `shell` with `app` is E1722, no `app` W1723.
- A recorded session of such a page replays: `replay(session, { routes, serve: (ctx) => createApp({ topology, deployable, routes, ctx }), user })` over empty sim storage; a guarded page needs `user`, or its redirect is E2003.
- Two users: two harnesses over one `app` and `ctx`, each with `routes: () => import("./webRoutes.ts")` for its own client modules. Shared client stores are E1720.
- `shell: true` runs the page as in a native shell: `t.documents()` lists what the external browser opened, `t.returnLink(url)` delivers a return link. Without `user` it sends `GET /__keel/user` at start and after each mount answer: route it to `app.fetch`, or pass `user`.
- `h.requests()` lists what the page sent in order, `{ method, url, headers }` (header names): with `app` or `shell` that browser's, else every fetch on `ctx`. An unrouted, dropped or offline request fails nothing: assert the whole log with `toEqual`. With `identity.ts` pass the mount: `import mount from '../identity.ts'`, `renderRoute(id, { routes, mount })`; the router then reads `/__keel/user` (not with `user`) and matches no page under the mount. Without `mount` the test is E1730; with `app`, E1722.
- A passing `renderRoute` runs axe-core, token contrast and reversed focus order and claims `a11y:`; E1703, E1804, E1820, E1821 fail it; E1702: role or name differs from `a11y.json`. Without `artifacts` it takes that file and `tokens.ts`; given, those alone (`{}`: none).

## Properties and state charts

```ts
import { s } from "@keel/schema";
import { chart } from "@keel/std-statecharts";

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
```

```ts
import { coverage } from "@keel/std-statecharts";
import { explore, properties } from "@keel/testing";
import { expect, test } from "vitest";
import { saveChart } from "../modules/demo/saveChart.ts";

test("a retry passes properties", async () => {
  await properties(saveChart.events.failed, { runs: 100, seed: 7 });
});
test("no state is unreachable or stuck", () => {
  expect(coverage(saveChart, explore(Object.values(saveChart.events)))).toEqual({ unreached: [], dead: [] });
});
```
- `properties(Comp | tx, { runs: 100, seed })`: a component renders without throwing, matches `a11y.json`, has no axe violations and renders equally under one seed. A transaction gets generated states and payloads: its output parses, every `invariant(store, fn)` holds, and `undo` restores. A plain-string `id` prop is generated id-shaped. E1704 carries the seed, run and shrunk case in its `fix`; replay with `KEEL_SEED=<n>`.
- A store factory such as `savedStores()` makes reactive state: run it, and a test's own root, in `scope(() => undefined, { detached: true }).run` (else E1203, E1208); test defects with `isDefect(v, code)`.
- A flow with states is a `chart` in a client-safe module file (in a test: E1203); it compiles to the store of its id and a transaction per event (`c.events`). `keel check` reports E2751-E2755 (all literals, no spreads or computed keys).

## Ledger rungs

A passing test credits every public export its body, or a helper it calls in its own file or a relative import, names; a component reached only through a probe file is not credited: name it (`render(Chart, ...)`). Rungs, highest held: `example` (a passing test), `probabilistic` (100-run `properties`, `simulate` or fast-check `fc.assert`, literal or imported seed; `fast-check` in `devDependencies` for a plain function), `exhaustive` and `proven` (keel-proofs; an `expectTypeOf` test is `proven`), `monitored` (production runs in `.keel/monitored.json`, from `keel session monitor <url>`). `keel ledger --diff`: E1706 a lower rung than committed or more `unsafe`. Rungs need `keel test`'s `reports/tests/run.json` (W1733). A conformance file cites a spec clause per header line: `// Spec: <section>, clause "<bullet>"` (inner `"` as `\"`); any other `// Spec:` line is E1732; two bullets of one section with one text are E1733. A negative type test (keel skill) gives no rung. `render` types callback props and schema props `unknown` (parsed at run time): a negative type test of a schema prop calls `Chart({ ... })`.
