import type ts from "typescript";
import { levels } from "./levels.ts";

type Frame = {
  readonly table: Table;
  readonly t: ts.Type;
  /** Its index on the stack. */
  readonly at: number;
  /** The lowest frame on the stack a type read inside this one leaned on: its own index when none below. */
  low: number;
  /** Whether a value inside was shaped by the bound of `levels`: then it is this walk's alone. */
  cut: boolean;
  /** Whether a type read inside met this frame's type again while it was being read. */
  cycle: boolean;
  /** Whether a type of its cycle took a new bit this round. */
  changed: boolean;
  round: number;
};
type Table = {
  readonly step: (t: ts.Type) => number;
  readonly guard: ReturnType<typeof levels>;
  /** The values that are the least ones: kept for every later walk. */
  readonly exact: Map<ts.Type, number>;
  /** The values a cut shaped, kept until the outermost walk ends. */
  readonly transient: Map<ts.Type, number>;
  readonly open: Map<ts.Type, Frame>;
  /** A type of a cycle read this round, with the frame its value leans on. */
  readonly known: Map<ts.Type, { readonly bits: number; readonly owner: Frame; readonly round: number }>;
  /** The bits each type of a cycle has taken so far: what a type met again while it is read gives. */
  readonly seeds: Map<ts.Type, number>;
};

/**
 * The walks over types of k.stored Keeps, each a table of bits gathered from the types a type is made of: `table(step)`
 * gives the walk, and `step(t)` reads one type, calling the walks for its parts. A walk's value is the least one every
 * step agrees with. A type met again while it is being read gives the bits it has taken so far, and the types of that
 * cycle are read again, round by round, until none takes a new bit; a round adds a bit to some type or is the last, so
 * the rounds end. Each table goes five levels of one declaration deep at most (`levels`); a value the bound shaped is
 * kept only until the outermost walk ends, and every other value for good. The tables share one stack, so a cycle
 * through two of them (`direct` and `kept`) is one cycle.
 */
export function leastBits(): (step: (t: ts.Type) => number) => (t: ts.Type) => number {
  const stack: Frame[] = [];
  const tables: Table[] = [];
  /**
   * The types of a cycle read since a frame began, each once: the frame settles each of them once, with its last value,
   * when it ends as the cycle's lowest. A type read again in the same round (after the frame it leaned on has ended) is
   * the same member, its value in `known` replaced.
   */
  const members: { readonly table: Table; readonly t: ts.Type }[] = [];
  const lean = (low: number, cut: boolean, changed: boolean): void => {
    const top = stack.at(-1);
    if (top === undefined) return;
    top.low = Math.min(top.low, low);
    top.cut ||= cut;
    top.changed ||= changed;
  };
  const walk = (table: Table, t: ts.Type): number => {
    const exact = table.exact.get(t);
    if (exact !== undefined) return exact;
    const open = table.open.get(t);
    if (open !== undefined) {
      open.cycle = true;
      lean(open.at, false, false);
      return table.seeds.get(t) ?? 0;
    }
    const known = table.known.get(t);
    if (known !== undefined && stack[known.owner.at] === known.owner && known.owner.round === known.round) {
      lean(known.owner.at, false, false);
      return known.bits;
    }
    const transient = table.transient.get(t);
    if (transient !== undefined) {
      lean(stack.length, true, false);
      return transient;
    }
    if (!table.guard.enter(t)) {
      lean(stack.length, true, false);
      return 0;
    }
    const frame: Frame = {
      table,
      t,
      at: stack.length,
      low: stack.length,
      cut: false,
      cycle: false,
      changed: false,
      round: 0,
    };
    stack.push(frame);
    table.open.set(t, frame);
    const start = members.length;
    let bits = 0;
    try {
      for (;;) {
        members.length = start;
        frame.low = frame.at;
        frame.cut = false;
        frame.changed = false;
        bits = table.step(t);
        if (frame.low < frame.at || !frame.cycle) break;
        // The lowest type of a cycle: read it again while it or a type of the cycle took a new bit.
        const seed = table.seeds.get(t) ?? 0;
        bits |= seed;
        table.seeds.set(t, bits);
        if (bits === seed && !frame.changed) break;
        frame.round++;
      }
    } finally {
      stack.pop();
      table.open.delete(t);
      table.guard.leave(t);
    }
    if (frame.low < frame.at) {
      // A type of a cycle that runs through a frame below: its value waits for that frame's last round.
      const owner = stack[frame.low];
      const seed = table.seeds.get(t) ?? 0;
      const joined = seed | bits;
      table.seeds.set(t, joined);
      if (owner !== undefined) table.known.set(t, { bits: joined, owner, round: owner.round });
      if (!members.some((m) => m.table === table && m.t === t)) members.push({ table, t });
      lean(frame.low, frame.cut, frame.changed || joined !== seed);
      return joined;
    }
    lean(stack.length, frame.cut, false);
    const settled = frame.cut ? table.transient : table.exact;
    settled.set(t, bits);
    table.seeds.delete(t);
    for (const m of members.slice(start)) {
      const value = m.table.known.get(m.t)?.bits ?? m.table.seeds.get(m.t) ?? 0;
      (frame.cut ? m.table.transient : m.table.exact).set(m.t, value);
      m.table.known.delete(m.t);
      m.table.seeds.delete(m.t);
    }
    members.length = start;
    if (stack.length === 0) for (const each of tables) each.transient.clear();
    return bits;
  };
  return (step) => {
    const table: Table = {
      step,
      guard: levels(),
      exact: new Map(),
      transient: new Map(),
      open: new Map(),
      known: new Map(),
      seeds: new Map(),
    };
    tables.push(table);
    return (t) => walk(table, t);
  };
}
