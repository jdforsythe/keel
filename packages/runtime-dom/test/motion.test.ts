// @vitest-environment happy-dom
// Enter, exit and stagger (k.runtime Motion), with the platform's animations stood in for. Property seed: 1337.
import { createCtx } from "@keel/ctx";
import * as fc from "fast-check";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { mount } from "../src/index.ts";
import { leave, motionOn, playMotion } from "../src/motion/index.ts";
import { clone, cond, list, template } from "../src/ops/index.ts";
import { SEED, rootSignal } from "./support.ts";
import { testCtx } from "./testCtx.ts";

const BOX = template("<div><!----></div>");
const UL = template("<ul><!----></ul>");

/** A stand-in animation: `finished` settles when the test calls `end`. */
interface Running {
  readonly finished: Promise<void>;
  readonly end: () => void;
  readonly effect: { getComputedTiming(): { endTime: number } };
}
/** The stand-in animations' delay plus duration, in ms. */
let bound = 60_000;
const running = new Map<Element, Running>();
const startOf = (el: Element): Running | undefined => running.get(el);

beforeEach(() => {
  running.clear();
  bound = 60_000;
  // happy-dom runs no CSS: an element whose motion class meets its attribute has one animation until `end`.
  Reflect.defineProperty(Element.prototype, "getAnimations", {
    configurable: true,
    value(this: Element) {
      const on = [...this.classList].some(
        (c) =>
          (c.startsWith("k-exit-") && this.hasAttribute("data-k-exiting")) ||
          (c.startsWith("k-enter-") && this.hasAttribute("data-k-entering")),
      );
      if (!on) return [];
      let r = running.get(this);
      if (r === undefined) {
        let end = (): void => {};
        const finished = new Promise<void>((resolve) => {
          end = resolve;
        });
        r = { finished, end, effect: { getComputedTiming: () => ({ endTime: bound }) } };
        running.set(this, r);
      }
      return [r];
    },
  });
  motionOn();
});
afterEach(() => {
  Reflect.deleteProperty(Element.prototype, "getAnimations");
});

const anchorOf = (el: Element): Node => {
  const a = el.lastChild;
  if (a === null) throw new Error("no anchor");
  return a;
};
const flush = async (): Promise<void> => {
  for (let i = 0; i < 4; i++) await Promise.resolve();
};

/** An `If` over `when` whose branch is `div#note.<cls>` holding `span#note.t[data-k]`. */
function noteApp(when: { get(): boolean }, cls: string, ctx = createCtx({})) {
  const host = document.createElement("div");
  document.body.append(host);
  const dispose = mount(
    () => {
      const box = clone(BOX);
      cond(
        anchorOf(box),
        () => when.get(),
        () => {
          const d = document.createElement("div");
          d.id = "note";
          d.className = cls;
          const t = document.createElement("span");
          t.id = "note.t";
          t.setAttribute("data-k", "x");
          d.append(t);
          return d;
        },
      );
      return box;
    },
    host,
    { ctx },
  );
  return {
    host,
    note: () => host.querySelector(".".concat(cls.split(" ")[0] ?? "")),
    dispose: () => {
      dispose();
      host.remove();
    },
  };
}

describe("exit", () => {
  it("keeps a removed root element with `exit` in place, inert and id-less, until its animation ends", async () => {
    const when = rootSignal(true);
    const app = noteApp(when, "k-exit-a");
    const el = app.note();
    expect(el?.hasAttribute("data-k-exiting")).toBe(false);
    when.set(false);
    expect(el?.isConnected).toBe(true);
    expect(el?.hasAttribute("inert")).toBe(true);
    expect(el?.hasAttribute("data-k-exiting")).toBe(true);
    expect(app.host.querySelectorAll("[id],[data-k]").length).toBe(0);
    if (el === null || el === undefined) throw new Error("no note");
    startOf(el)?.end();
    await flush();
    expect(el.isConnected).toBe(false);
    app.dispose();
  });

  it("takes every name off an exiting subtree, so none of its fields is submitted with a form", () => {
    const when = rootSignal(true);
    const app = noteApp(when, "k-exit-a");
    const el = app.note();
    const field = document.createElement("input");
    field.name = "n";
    field.value = "v";
    el?.append(field);
    const form = document.createElement("form");
    app.host.before(form);
    form.append(app.host);
    expect([...new FormData(form).keys()]).toEqual(["n"]);
    when.set(false);
    expect(el?.hasAttribute("data-k-exiting")).toBe(true);
    expect(app.host.querySelectorAll("[name]").length).toBe(0);
    expect([...new FormData(form).keys()]).toEqual([]);
    app.dispose();
    form.remove();
  });

  it("removes in the commit an element with no `exit`, under a sim ctx, and while a navigation commits", () => {
    const plain = rootSignal(true);
    const a = noteApp(plain, "k-p-2");
    const el = a.note();
    plain.set(false);
    expect(el?.isConnected).toBe(false);
    a.dispose();

    const sim = rootSignal(true);
    const b = noteApp(sim, "k-exit-a", testCtx);
    const simEl = b.note();
    sim.set(false);
    expect(simEl?.isConnected).toBe(false);
    b.dispose();

    const nav = rootSignal(true);
    const c = noteApp(nav, "k-exit-a");
    const navEl = c.note();
    leave(() => nav.set(false));
    expect(navEl?.isConnected).toBe(false);
    c.dispose();
  });

  it("leaves after delay plus duration plus a frame when the animation never says it ended", async () => {
    bound = 1;
    const when = rootSignal(true);
    const app = noteApp(when, "k-exit-a");
    const el = app.note();
    when.set(false);
    expect(el?.isConnected).toBe(true);
    for (let i = 0; i < 20 && el?.isConnected === true; i++) await new Promise((r) => setTimeout(r, 5));
    expect(el?.isConnected).toBe(false);
    app.dispose();
  });

  it("removes in the commit an exit of 0 ms, and an entering element that exits loses data-k-entering", () => {
    bound = 0;
    const zero = rootSignal(true);
    const a = noteApp(zero, "k-exit-a");
    const el = a.note();
    zero.set(false);
    expect(el?.isConnected).toBe(false);
    a.dispose();

    bound = 60_000;
    const when = rootSignal(false);
    const b = noteApp(when, "k-enter-a k-exit-a");
    when.set(true);
    const both = b.note();
    expect(both?.hasAttribute("data-k-entering")).toBe(true);
    when.set(false);
    expect(both?.hasAttribute("data-k-exiting")).toBe(true);
    expect(both?.hasAttribute("data-k-entering")).toBe(false);
    b.dispose();
  });

  it("over any toggle sequence, at most one element holds the id `note` and it is the live branch (property)", async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.array(fc.boolean(), { minLength: 1, maxLength: 10 }),
        fc.array(fc.boolean()),
        async (steps, ends) => {
          const when = rootSignal(true);
          const app = noteApp(when, "k-exit-a");
          let i = 0;
          for (const v of steps) {
            when.set(v);
            if (ends[i++] === true) for (const r of running.values()) r.end();
            await flush();
            const ids = app.host.querySelectorAll("#note");
            expect(ids.length).toBe(v ? 1 : 0);
            for (const e of app.host.querySelectorAll("[data-k-exiting]")) expect(e.hasAttribute("inert")).toBe(true);
          }
          app.dispose();
          running.clear();
        },
      ),
      { seed: SEED, numRuns: 30 },
    );
  });
});

describe("enter", () => {
  it("does not play on the op's first run, and plays on a later insert until the animation ends", async () => {
    const when = rootSignal(true);
    const app = noteApp(when, "k-enter-a");
    expect(app.note()?.hasAttribute("data-k-entering")).toBe(false);
    when.set(false);
    when.set(true);
    const el = app.note();
    expect(el?.hasAttribute("data-k-entering")).toBe(true);
    if (el === null || el === undefined) throw new Error("no note");
    startOf(el)?.end();
    await flush();
    expect(el.hasAttribute("data-k-entering")).toBe(false);
    app.dispose();
  });

  it("a branch the first run skipped enters when it first renders", () => {
    const when = rootSignal(false);
    const app = noteApp(when, "k-enter-a");
    when.set(true);
    expect(app.note()?.hasAttribute("data-k-entering")).toBe(true);
    app.dispose();
  });

  it("numbers the rows one commit inserts into a `For`, from 0, at most 11", () => {
    const items = rootSignal<number[]>([0, 1]);
    const host = document.createElement("div");
    document.body.append(host);
    const dispose = mount(
      () => {
        const ul = clone(UL);
        list(
          anchorOf(ul),
          () => items.get(),
          (i) => i,
          () => {
            const li = document.createElement("li");
            li.className = "k-enter-a";
            return li;
          },
        );
        return ul;
      },
      host,
      { ctx: createCtx({}) },
    );
    const rows = (): Element[] => [...host.querySelectorAll("li")];
    expect(rows().filter((r) => r.hasAttribute("data-k-entering")).length).toBe(0);
    items.set(Array.from({ length: 16 }, (_, i) => i));
    const fresh = rows().slice(2);
    expect(fresh.map((r) => r.getAttribute("data-k-stagger"))).toEqual([
      null,
      ...Array.from({ length: 13 }, (_, i) => String(Math.min(i + 1, 11))),
    ]);
    expect(fresh.every((r) => r.hasAttribute("data-k-entering"))).toBe(true);
    expect(rows()[0]?.hasAttribute("data-k-entering")).toBe(false);
    dispose();
    host.remove();
  });
});

/** A `For` over `items` whose rows are `li.k-exit-a` holding their key, with the nodes moved within the `ul` logged. */
function rowsApp(items: { get(): string[] }) {
  const host = document.createElement("div");
  document.body.append(host);
  const moved: Node[] = [];
  let ul: Element | null = null;
  const dispose = mount(
    () => {
      const u = clone(UL);
      if (!(u instanceof Element)) throw new Error("no ul");
      ul = u;
      Reflect.defineProperty(u, "insertBefore", {
        value(this: Node, n: Node, ref: Node | null): Node {
          if (n.parentNode === this) moved.push(n);
          return Node.prototype.insertBefore.call(this, n, ref);
        },
      });
      list(
        anchorOf(u),
        () => items.get(),
        (k) => k,
        (k) => {
          const li = document.createElement("li");
          li.className = "k-exit-a";
          li.textContent = k();
          return li;
        },
      );
      return u;
    },
    host,
    { ctx: createCtx({}) },
  );
  const lis = (): Element[] => [...(ul?.querySelectorAll("li") ?? [])];
  return {
    moved,
    lis,
    /** The rows in document order, an exiting one marked `*`. */
    seen: () => lis().map((li) => `${li.textContent ?? ""}${li.hasAttribute("data-k-exiting") ? "*" : ""}`),
    anchor: () => ul?.lastChild ?? null,
    dispose: () => {
      dispose();
      host.remove();
    },
  };
}

describe("a For's exiting rows", () => {
  it("an exiting row stays where it was, and a row added later goes after it", () => {
    const items = rootSignal(["a", "b", "c"]);
    const app = rowsApp(items);
    items.set(["a", "c"]);
    expect(app.seen()).toEqual(["a", "b*", "c"]);
    items.set(["a", "c", "d"]);
    expect(app.seen()).toEqual(["a", "b*", "c", "d"]);
    items.set(["c", "a", "d"]);
    expect(app.seen()).toEqual(["c", "a", "b*", "d"]);
    expect(app.moved.some((n) => n.textContent === "b")).toBe(false);
    app.dispose();
  });

  it("over any inserts, removes and moves with exits pending, live rows follow the data and an exiting row is never moved (property)", async () => {
    type Step =
      | { readonly op: "insert"; readonly at: number }
      | { readonly op: "remove"; readonly at: number }
      | { readonly op: "move"; readonly from: number; readonly to: number }
      | { readonly op: "end"; readonly at: number };
    const step: fc.Arbitrary<Step> = fc.oneof(
      fc.record({ op: fc.constant<"insert">("insert"), at: fc.nat(8) }),
      fc.record({ op: fc.constant<"remove">("remove"), at: fc.nat(8) }),
      fc.record({ op: fc.constant<"move">("move"), from: fc.nat(8), to: fc.nat(8) }),
      fc.record({ op: fc.constant<"end">("end"), at: fc.nat(8) }),
    );
    await fc.assert(
      fc.asyncProperty(fc.array(step, { minLength: 1, maxLength: 16 }), async (steps) => {
        let next = 0;
        const fresh = (): string => `r${next++}`;
        let data = [fresh(), fresh(), fresh()];
        const items = rootSignal(data);
        const app = rowsApp(items);
        for (const s of steps) {
          const before = data;
          if (s.op === "end") {
            const exiting = app.lis().filter((li) => li.hasAttribute("data-k-exiting"));
            const el = exiting[s.at % Math.max(1, exiting.length)];
            if (el !== undefined) startOf(el)?.end();
            await flush();
            continue;
          }
          const d = [...data];
          if (s.op === "insert") d.splice(s.at % (d.length + 1), 0, fresh());
          else if (s.op === "remove" && d.length > 0) d.splice(s.at % d.length, 1);
          else if (s.op === "move" && d.length > 0) {
            const [k] = d.splice(s.from % d.length, 1);
            if (k !== undefined) d.splice(s.to % (d.length + 1), 0, k);
          }
          data = d;
          app.moved.length = 0;
          items.set(d);
          const lis = app.lis();
          const live = lis.filter((li) => !li.hasAttribute("data-k-exiting"));
          // Each live row is in the order of the data.
          expect(live.map((li) => li.textContent)).toEqual(d);
          // An exiting row is never moved: it stays at its place until it leaves.
          for (const li of lis) if (li.hasAttribute("data-k-exiting")) expect(app.moved).not.toContain(li);
          // A commit that only inserts or removes moves no row that stays, and a new row sits directly before the
          // live row after it in the data (after any exiting rows there), or last.
          const stays = before.filter((k) => d.includes(k));
          if (stays.join() === d.filter((k) => before.includes(k)).join()) {
            expect(app.moved.filter((n) => stays.includes(n.textContent ?? ""))).toEqual([]);
            d.forEach((k, i) => {
              if (before.includes(k)) return;
              const node = live[i];
              const after = d[i + 1] === undefined ? app.anchor() : (live[i + 1] ?? null);
              expect(node?.nextSibling).toBe(after);
            });
          }
        }
        app.dispose();
        running.clear();
      }),
      { seed: SEED, numRuns: 60 },
    );
  });
});

describe("a dialog's own enter and exit (playMotion)", () => {
  it("an exit that starts while the enter plays takes data-k-entering off, as an exiting element's does", () => {
    const el = document.createElement("dialog");
    el.className = "k-enter-a k-exit-a";
    document.body.append(el);
    const play = playMotion();
    play(el, "enter", () => {});
    expect(el.hasAttribute("data-k-entering")).toBe(true);
    // The stand-in keeps one animation per element: the exit's is a new one.
    running.delete(el);
    play(el, "exit", () => {});
    expect(el.hasAttribute("data-k-exiting")).toBe(true);
    expect(el.hasAttribute("inert")).toBe(true);
    expect(el.hasAttribute("data-k-entering")).toBe(false);
    el.remove();
  });
});
