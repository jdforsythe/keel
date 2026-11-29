// @vitest-environment node
// Spec: k.runtime, clause "In Chromium, a `For` over a signal holding `['a', 'b', 'c']` whose row is a `Box` with that `exit`: setting `['a', 'c']`, then `['a', 'c', 'd']`, then `['c', 'a', 'd']` gives the rows in the order `a b c`, `a b c d`, `c a b d`, `b` exiting and the same node in each."
// k.runtime, Motion (Exit): "A `For` moves only its live rows: an exiting row stays in place until it leaves, a new row goes directly before the live row after it in the items (after any exiting row there) or last, and a commit that only inserts or removes rows moves no row that stays."
// Seed: 1337 (no property: the clause names three commits). Method: motion-browser-app.ts (the fixture built once by `keel build`, each case its own host and Chromium).
// The clause's items are strings, but a `For` needs `key` naming a field of the item (E1001, k.compiler Rules), so the fixture's items are
// `{ id: 'a' }` and so on, keyed `id`; the order and identity the clause states are the same. The fixture's `m.rows` holds the `For` over `rows`, each row a `Box` with `exit` fade at `slow` (1000 ms) whose text is its item; `m.rows.ac`,
// `m.rows.acd` and `m.rows.cad` set the three values. A commit is the click and 50 microtasks in one evaluation, no frame, so all three run well
// inside `b`'s 1000 ms exit. The rows are `m.rows`' element children; "the same node" is each item's element compared with the one first seen
// for it (`a`, `b`, `c` at the start, `d` at its insertion). No non-browser case: in the harness and under happy-dom no animation runs, so the
// exit removes `b` in the commit (k.runtime Motion) and the clause's `b` exiting cannot be shown there.
import { fixedTime } from "@keel/tooling/test-time";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { cleanup, reasons } from "../../testing/conformance/e2e-support.ts";
import { type K, type Run, buildMotion, withPage } from "./motion-browser-app.ts";

let built: { dir: string; run: Run } | undefined;
beforeAll(() => {
  built = buildMotion();
}, fixedTime(600_000));
afterAll(cleanup);

const dirOf = (): string => {
  expect(built?.run.status, reasons(built?.run)).toBe(0);
  return built?.dir ?? "";
};

type Row = { readonly text: string; readonly exiting: boolean; readonly same: boolean };

describe("k.runtime Motion in Chromium: a `For`'s rows with `exit`", () => {
  it(
    "setting `['a', 'c']`, then `['a', 'c', 'd']`, then `['c', 'a', 'd']` gives the rows in the order `a b c`, `a b c d`, `c a b d`, `b` exiting and the same node in each",
    async () => {
      await withPage(dirOf(), "/", {}, async (page) => {
        const seen = await page.evaluate(async () => {
          const k: K = Reflect.get(window, "__k");
          const list = document.getElementById("m.rows");
          if (list === null) throw new Error("no m.rows");
          const first = new Map<string, Element>();
          const read = (): Row[] =>
            Array.from(list.children).map((e) => {
              const text = (e.textContent ?? "").trim();
              if (!first.has(text)) first.set(text, e);
              return { text, exiting: e.hasAttribute("data-k-exiting"), same: first.get(text) === e };
            });
          const start = read();
          const steps: Row[][] = [];
          for (const id of ["m.rows.ac", "m.rows.acd", "m.rows.cad"]) {
            const b = document.getElementById(id);
            if (!(b instanceof HTMLButtonElement)) throw new Error(`no ${id}`);
            b.click();
            await k.flush();
            steps.push(read());
          }
          return { start, steps };
        });
        expect(seen.start.map((r) => r.text)).toEqual(["a", "b", "c"]);
        const orders = [
          ["a", "b", "c"],
          ["a", "b", "c", "d"],
          ["c", "a", "b", "d"],
        ];
        orders.forEach((order, i) => {
          const rows = seen.steps[i] ?? [];
          expect(rows.map((r) => r.text)).toEqual(order);
          expect(rows.filter((r) => r.exiting).map((r) => r.text)).toEqual(["b"]);
          expect(rows.every((r) => r.same)).toBe(true);
        });
      });
    },
    fixedTime(60_000),
  );
});
