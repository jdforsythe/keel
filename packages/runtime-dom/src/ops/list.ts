import { computed, scope } from "@keel/reactive";
import { kernelEffect as effect } from "@keel/reactive/internal";
import type { Unit } from "../internal/Unit.ts";
import { consumed } from "../internal/consumed.ts";
import { current } from "../internal/current.ts";
import { idOf } from "../internal/idOf.ts";
import { prepare } from "../internal/prepare.ts";
import { renderUnit } from "../internal/renderUnit.ts";
import { report } from "../internal/report.ts";
import { writesOf } from "../internal/writesOf.ts";

type Row = { unit: Unit | null; rendered: boolean };

/**
 * `For`: one row per distinct `key(item)` of `each()`, in order, before `anchor`. Rows are keyed: when
 * the order changes rows move (node identity kept); a row is created only for a new key and disposed
 * when its key leaves, so a row whose key stays keeps its nodes (and focus, selection and input state) whatever
 * its item object. `item()`/`index()` give the row's current item and position: a binding reading them updates
 * in place; the row, like every unit, is built untracked, so a read at its top level is the value at build. First key
 * wins.
 * Rows live in the op's own `home` scope (`home.run`), so reruns of the reconcile effect never dispose them.
 * `empty`, when given, renders (in its own scope) while `each()` has no rows and is removed when rows arrive.
 */
export function list<T>(
  anchor: Node,
  each: () => readonly T[],
  key: (item: T) => unknown,
  render: (item: () => T, index: () => number) => Node,
  empty?: () => Node,
): void {
  const parent = current("list");
  const at = idOf(anchor);
  const { end, claim } = prepare(anchor);
  type Slot = { readonly item: T; readonly index: number };
  const byKey = computed(() => {
    const m = new Map<unknown, Slot>();
    each().forEach((item, index) => {
      const k = key(item);
      if (!m.has(k)) m.set(k, { item, index });
    });
    return m;
  });
  const rows = new Map<unknown, Row>();
  const home = scope(() => {});
  let order: unknown[] = [];
  let pending = 0;
  let hydrate = claim;
  let emptyUnit: Unit | null = null;
  // Rows the op's first run renders do not enter; later, the n-th new row of a run is n (k.runtime Motion).
  let first = true;
  // Rows' nodes, with the exiting rows left among them (k.runtime Motion), are the contiguous run before `end`. One
  // forward pass from the run's first live node: an exiting node is passed over and never moved (moving it would
  // restart its animation), a live node already in place stays, any other is moved before the next live node, so new
  // rows (rendered before `end`) move into place after the exiting rows there and do not displace the rows they
  // precede. Rows claimed while resuming are in place already, and an op inside one may not have rendered yet, so a
  // resuming run places nothing.
  const place = (): void => {
    const p = end.parentNode;
    if (pending > 0 || p === null) return;
    const want = order.flatMap((k) => rows.get(k)?.unit?.nodes() ?? []);
    const live = new Set(want);
    let cursor: Node | null = end;
    for (let seen = 0; seen < want.length && cursor !== null; ) {
      cursor = cursor.previousSibling;
      if (cursor !== null && live.has(cursor)) seen++;
    }
    cursor ??= p.firstChild;
    for (const n of want) {
      while (cursor !== null && cursor !== end && !live.has(cursor)) cursor = cursor.nextSibling;
      if (n === cursor) cursor = n.nextSibling;
      else p.insertBefore(n, cursor);
    }
  };
  effect(
    () => {
      let m: Map<unknown, Slot>;
      try {
        m = byKey.get();
      } catch (error) {
        report(parent, error, at);
        return;
      }
      order = [...m.keys()];
      for (const [k, row] of rows) {
        if (m.has(k)) continue;
        if (!row.rendered) pending--;
        row.unit?.dispose();
        rows.delete(k);
      }
      const h = hydrate;
      hydrate = null;
      if (m.size > 0 && emptyUnit !== null) {
        emptyUnit.dispose();
        emptyUnit = null;
      }
      if (m.size === 0 && empty !== undefined) {
        if (emptyUnit === null) {
          emptyUnit = home.run(() =>
            renderUnit(parent, parent.catcher, end, empty, h, at, h === null ? undefined : () => consumed(h)),
          );
        }
      } else if (h !== null && m.size === 0) consumed(h);
      let fresh = 0;
      const ranBefore = !first;
      first = false;
      for (const [k, slot] of m) {
        if (rows.has(k)) continue;
        const enter = ranBefore ? fresh++ : -1;
        const row: Row = { unit: null, rendered: false };
        rows.set(k, row);
        pending++;
        const row$ = (): Unit => {
          let item = slot.item;
          let index = slot.index;
          return renderUnit(
            parent,
            parent.catcher,
            end,
            () => {
              // Separate computeds: a move (index change) never invalidates readers of item(), and vice versa.
              const itemC = computed(() => {
                item = byKey.get().get(k)?.item ?? item;
                return item;
              });
              const indexC = computed(() => {
                index = byKey.get().get(k)?.index ?? index;
                return index;
              });
              return render(
                () => itemC.get(),
                () => indexC.get(),
              );
            },
            h,
            at,
            () => {
              if (!row.rendered) {
                row.rendered = true;
                pending--;
                if (pending === 0 && h !== null) consumed(h);
              }
              if (h === null) place();
            },
            enter,
          );
        };
        row.unit = home.run(row$);
      }
      if (h === null) place();
    },
    { writes: writesOf(parent) },
  );
}
