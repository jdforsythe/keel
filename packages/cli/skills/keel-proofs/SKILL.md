---
name: keel-proofs
description: "Prove stores and async code: explore, prove (Z3), simulate, beside properties, rungs; E1708-E1710, E1715-E1718, E1721, E1727-E1729, W1608"
---

# Proofs

Sections: `keel docs k.model`, `k.prove`, `k.sim`, `k.ledger`; a code: `keel explain E1716`. Components, routes, `properties` and charts: keel-testing.

## Which tool

- `properties(tx, { runs: 100, seed })` samples states and payloads: the output parses, each `invariant` holds, `undo` restores. Rung `probabilistic`.
- `explore(txs, { from, payloads, depth })` visits every state reachable within `depth`: `exhaustive`. With none of the three (the closed form) it visits every state the store reaches: `proven`. It needs a finite space.
- `await prove(txs)` proves the invariants by induction for every state and payload the schemas allow, finite or not, with Z3: `proven`. It reads only functions in the fragment.
- `simulate(scenario, { runs: 100, seed })` runs async code under delays, drops, 503s, storage failures and offline windows: `probabilistic`.

Reach for `prove` when a schema has no bound (`s.int()` with no `max`, `s.string()` ids, arrays) and the functions fit the fragment; for `explore` when the space is finite, when `from` and `depth` bound the question, or when `prove` says E1715; for `simulate` for anything that awaits. Keep `properties` beside either: it also checks `undo`.

```ts
import { s } from "@keel/schema";
import { invariant, store, transaction } from "@keel/store";

export const count = store(s.object({ n: s.int({ min: 0, max: 9 }) }), { n: 0 }, { id: "demo.count" });
invariant(count, (v) => v.n >= 0);
export const inc = transaction(count, "demo.inc", s.object({}), (v) => (v.n < 9 ? { n: v.n + 1 } : v));
export const dec = transaction(count, "demo.dec", s.object({}), (v) => (v.n > 0 ? { n: v.n - 1 } : v));

export const list = store(s.object({ ids: s.array(s.string()) }), { ids: [] }, { id: "demo.list" });
invariant(list, (v) => new Set(v.ids.map((x) => x)).size === v.ids.length);
export const add = transaction(list, "demo.add", s.object({ id: s.string() }), (v, p) =>
  v.ids.some((x) => x === p.id) ? v : { ids: [...v.ids, p.id] },
);

export const debt = store(s.object({ n: s.int({ min: 0 }) }), { n: 0 }, { id: "demo.debt" });
invariant(debt, (v) => v.n >= 0);
export const pay = transaction(debt, "demo.pay", s.object({}), (v) => ({ n: v.n - 1 }));
```

```ts
import { action, manifest } from "@keel/router";
import { contract } from "@keel/router/contract";
import { ok, s } from "@keel/schema";
import { createApp, topology } from "@keel/server";
import { explore, simulate } from "@keel/testing";
import { prove } from "@keel/testing/prove";
import { expect, test } from "vitest";
import { add, dec, inc, pay } from "../modules/demo/demo.ts";

test("every state the count reaches keeps the invariant", () => {
  expect(explore([inc, dec]).complete).toBe(true);
});
test("ids stay unique for every list and id", async () => {
  expect(explore([add], { payloads: { "demo.add": [{ id: "a" }, { id: "b" }] }, depth: 3 }).states).toHaveLength(5);
  expect((await prove([add])).proven).toEqual(["demo.add"]);
});
test("paying from zero is a counterexample", async () => {
  await expect(prove([pay])).rejects.toMatchObject({ code: "E1716", message: expect.stringContaining('"state":{"n":0}') });
});

// A server app under `simulate` takes the run's `ctx`; faults make some requests 500.
const c = contract("notes", { "notes.page": { path: "/notes" } });
const post = action(c, "notes.page", { input: s.object({}) }, async () => ok(null));
const routes = manifest(c, { "notes.page": { component: () => document.createElement("main"), POST: post } });

test("a fetch survives drops, delays and 503s", async () => {
  await simulate(
    async ({ ctx, run }) => {
      ctx.net.route("https://api.test/*", () => new Response("ok"));
      const res = await ctx.net.fetch(new Request("https://api.test/n")).catch(() => null);
      await run();
      expect(res === null || res.status === 200 || res.status === 503).toBe(true);
    },
    { runs: 100, seed: 7 },
  );
});
test("a POST to the app replays to the same trace", async () => {
  await simulate(
    async ({ ctx, run }) => {
      const app = await createApp({ topology: topology({ web: { modules: ["notes"], adapter: "node" } }), routes, ctx });
      const headers = { origin: "http://localhost", "sec-fetch-site": "same-origin" };
      await app.fetch(new Request("http://localhost/notes", { method: "POST", body: new URLSearchParams(), headers }));
      await run();
      await app.close();
    },
    { runs: 100, seed: 7 },
  );
});
```

## explore

- `explore(txs, { from, payloads, depth, maxStates })` synchronously visits, breadth first, every state of one store, checking its invariants. Give `payloads: { 'demo.add': [...] }` where a payload schema is not finite (E1710). E1708 (thrown) an invariant broke (`data.snapshot` replays the shortest path); E1709 `maxStates` reached or a closed form that did not close. With a `depth` bound `complete` is `false` when states lie past it: assert `states.length` and `depth`, or `complete` only for the closed form, which names every transaction of the store.

## prove

`prove(txs, { rlimit })` from `@keel/testing/prove` runs in Node with the optional peer `z3-solver` in `devDependencies`. It resolves `{ proven, z3 }` (the names, the Z3 version) when `initial` passes and every transaction takes every state that satisfies the invariants, with every payload, to one that does.
- The fragment: parameters, `const`, `return`, `if`/`else`, `?:`, `&&`, `||`, `!`, `===`, comparisons, `+`, `-`, `*` by a literal; object literals, spread, field reads, `{ ...m, [k]: v }`; array spread, `.length`, `a[i]`, `.map`, `.some`, `.every`, `.find`; `new Set(a.map(f))` read by `.has(x)` or `.size === a.length`. No calls to other functions, loops or reassignment.
- Sorts come from the schemas: an `s.int` stays within its bounds and ±(2^53 − 1), so `n + 1` with no `max` and no guard is a counterexample; a union, format type, `s.json()` or `s.secret` has no sort.
- E1715 outside the fragment or no sort, naming the construct and offset or the path: use `explore`; a format field such as `line` is stored as `s.string()`, its format kept in the form's schema. E1716 a counterexample: the state and payload as JSON on the message's second line; the state may be unreachable, the invariant then true but not inductive: strengthen it, or `explore`. E1717 no verdict within `rlimit` (Z3 resource units, default 10,000,000; a verdict repeats). E1718 `z3-solver` missing. E1721 called in a worker thread: vitest `pool: "forks"`. E1710 an empty, mixed or repeated list.

## simulate

- `simulate(scenario, { runs, seed, horizon, replay, law, budget })` runs the scenario, in the run's async context, under generated delays, drops, `lost` responses, 503s, storage failures and offline windows. With no work of the run pending it moves the clock to the next deadline or offline window edge, up to the horizon, so a scenario awaits a job's effect or a delayed request directly. Pending work is every async resource but a promise made outside held work (a real timer, a hash, a file read) until Node closes it; held work until delivered, in start order; a harness call not stalled on `ctx.net`; work waiting on `ctx.clock` is parked.
- `run()` waits to the horizon, `run(ms)` exactly `ms` (integer 0 to 600,000, else `schema.invalid`), `run(0)` drains work now; `horizon: 0` leaves the clock to `ctx.clock.advance`. A capability's sim factory gets `hold(label, start)` only for work answering through something made outside the run. A sim ctx outside `simulate` is not driven.
- E1727: the scenario waits on nothing the run can move (raise `horizon` or `run(ms)`). E1728: held work waits on the sim clock, the real-time `budget` ran out with work in flight (labels listed; default the test's timeout less a tenth, else 300,000 ms), or work outlived the scenario (`app.close()`, `clearInterval`). E1729: two replays of one `SimRun` differ in trace, storage or store values (unseen work, or state kept across runs); the law check is on in `keel test` (`law: false` only for a scenario that counts its calls); `fix` shows `recorded:` and `replayed:`. W1608: an `import()` in app code is I/O the run neither waits for nor orders: import statically.
- E1727 and E1728 reach you as E1704 with the shrunk `SimRun`; `{ replay: simRun }` reruns it, `KEEL_SEED=<n>` a seed.

A rung needs the run report `keel test` writes, and the literal `runs: 100`, seed and `depth` above; `keel ledger --diff` reports E1706 for a lower rung than committed.
