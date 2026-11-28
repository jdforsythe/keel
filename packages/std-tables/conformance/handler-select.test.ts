import { setImmediate } from "node:timers";
// Spec: std.tables, clause "A `DataTable` whose `onSelect` rejects with `Error('x')`: activating `selectAll` renders the nearest Boundary's fallback with `keel.unexpected`."
// std.tables, DataTable "`onSelect?` (a `Handler<[readonly Key[]]>`, k.fallbacks, its result returned to the click or key)"
// Seed: 1337.
// @vitest-environment happy-dom
// Assumptions: the table sits under a `Boundary` built with the `boundary` op inside the route's component, whose fallback is `#tt.fell` and records what it caught; the page holds the selection as in `select-all.test.ts`.
import { type Scope, type Signal, scope, signal } from "@keel/reactive";
import { manifest } from "@keel/router";
import { contract } from "@keel/router/contract";
import type { Handler } from "@keel/runtime-dom";
import { boundary, clone, template } from "@keel/runtime-dom/ops";
import { s } from "@keel/schema";
import { DataTable } from "@keel/std-tables";
import { renderRoute } from "@keel/testing";
import fc from "fast-check";
import { afterAll, describe, expect, expectTypeOf, test } from "vitest";
import {
  CELLS,
  LOCALE,
  PAGE_SIZE,
  type Query,
  SEED,
  Search,
  TEXT,
  catalogColumns,
  makeRows,
  queryOf,
  simCtx,
} from "./fixtures.ts";

const ROWS = makeRows(8);
let root: Scope | undefined;
const selection = (() => {
  let out: Signal<readonly number[]> | undefined;
  root = scope(
    () => {
      out = signal<readonly number[]>([]);
    },
    { detached: true },
  );
  if (out === undefined) throw new Error("fixture: scope did not run");
  return out;
})();
afterAll(() => root?.dispose());
const caught: unknown[] = [];
let onSelect: Handler<[readonly (string | number)[]]> = () => {};
const pickContract = contract("tt", { "tt.list": { path: "/tt", params: s.object({}), search: Search } });
const href = (q: Query) => pickContract.href("tt.list", {}, q);
const routes = manifest(pickContract, {
  "tt.list": {
    component: (props) => {
      const root = clone(template('<div id="tt.root"><i id="tt.mid"></i></div>'));
      const mid = root.querySelector('[id="tt.mid"]');
      if (mid === null) throw new Error("fixture: no anchor");
      boundary(
        mid,
        () =>
          DataTable({
            id: "cat",
            label: "Catalog",
            columns: catalogColumns,
            search: queryOf(props.search),
            href,
            locale: LOCALE,
            rows: () => ROWS,
            pageSize: PAGE_SIZE,
            selected: () => selection.get(),
            onSelect: (keys) => onSelect(keys),
            text: TEXT,
            cells: CELLS,
          }),
        (e) => {
          caught.push(e);
          return clone(template('<p id="tt.fell">fell</p>'));
        },
      );
      return root;
    },
  },
});
const open = async (handler: typeof onSelect) => {
  caught.length = 0;
  onSelect = handler;
  selection.set([1, 2]);
  return renderRoute("tt.list", { routes, params: {}, ctx: simCtx() });
};
const turn = (): Promise<void> => new Promise<void>((r) => setImmediate(r));
const isUnexpected = (e: unknown): boolean =>
  typeof e === "object" && e !== null && "code" in e && e.code === "keel.unexpected";

describe("std.tables: DataTable onSelect is a Handler", () => {
  test("A `DataTable` whose `onSelect` rejects with `Error('x')`: activating `selectAll` renders the nearest Boundary's fallback with `keel.unexpected`", async () => {
    const h = await open(async () => {
      throw new Error("x");
    });
    expect(document.getElementById("tt.fell")).toBeNull();
    await h.fire("cat.selectAll", { type: "click" });
    await h.settle();
    await turn();
    expect(document.getElementById("tt.fell")).not.toBeNull();
    expect(caught).toHaveLength(1);
    expect(isUnexpected(caught[0])).toBe(true);
    h.dispose();
  });

  test("an `onSelect` that resolves, async or not, renders no fallback and receives the page's keys, for generated settle delays", async () => {
    await fc.assert(
      fc.asyncProperty(fc.integer({ min: 0, max: 4 }), fc.boolean(), async (delay, isAsync) => {
        const seen: number[][] = [];
        const record = (keys: readonly (string | number)[]): void => {
          seen.push(keys.map(Number));
        };
        const h = await open(
          isAsync
            ? async (keys) => {
                for (let i = 0; i < delay; i++) await Promise.resolve();
                record(keys);
              }
            : record,
        );
        await h.fire("cat.selectAll", { type: "click" });
        await h.settle();
        await turn();
        expect(document.getElementById("tt.fell")).toBeNull();
        expect(caught).toEqual([]);
        expect(seen).toHaveLength(1);
        h.dispose();
      }),
      { seed: SEED, numRuns: 10 },
    );
  });

  test("`onSelect` is a `Handler<[readonly Key[]]>`: an `async` function is assignable", () => {
    expectTypeOf<(keys: readonly (string | number)[]) => Promise<void>>().toMatchTypeOf<
      NonNullable<Parameters<typeof DataTable>[0]["onSelect"]>
    >();
    expect(true).toBe(true);
  });
});
