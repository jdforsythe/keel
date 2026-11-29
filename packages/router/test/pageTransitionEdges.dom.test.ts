// @vitest-environment happy-dom
// k.head Page transitions at their edges: the viewport bounds and value form of a shared element, the most one
// transition names, a document with no window; what `movesPage` needs; and `viewTransition`'s stylesheet, types and
// update. The platform's API is stood in for; happy-dom has none.
import { afterEach, describe, expect, it } from "vitest";
import { movesPage } from "../src/internal/movesPage.ts";
import { sharedRules } from "../src/internal/sharedRules.ts";
import { viewTransition } from "../src/internal/viewTransition.ts";

type Box = { top: number; left: number; bottom: number; right: number; width: number; height: number };
const square = (top: number, left = 0): Box => ({
  top,
  left,
  bottom: top + 10,
  right: left + 10,
  width: 10,
  height: 10,
});
const shared = (v: string, rect: Box = square(0)): HTMLElement => {
  const e = document.createElement("div");
  e.setAttribute("data-k-share", v);
  Reflect.defineProperty(e, "getBoundingClientRect", { value: () => rect });
  document.body.append(e);
  return e;
};
const names = (): string[] => sharedRules(document).map((r) => r.slice(r.indexOf('"') + 1, r.indexOf('"]')));

afterEach(() => {
  document.body.replaceChildren();
  Reflect.deleteProperty(document, "startViewTransition");
  Reflect.deleteProperty(window, "ViewTransition");
  Reflect.deleteProperty(window, "matchMedia");
  Reflect.deleteProperty(window, "getComputedStyle");
  document.adoptedStyleSheets = [];
});

describe("sharedRules: which elements are shown", () => {
  it("a box that only touches the viewport's edge, or has no width, is not shown; one a pixel inside is", () => {
    const h = window.innerHeight;
    const w = window.innerWidth;
    shared("above", { top: -10, left: 0, bottom: 0, right: 10, width: 10, height: 10 });
    shared("leftof", { top: 0, left: -10, bottom: 10, right: 0, width: 10, height: 10 });
    shared("below", square(h));
    shared("rightof", square(0, w));
    shared("flat", { top: 0, left: 0, bottom: 10, right: 0.5, width: 0, height: 10 });
    shared("intop", { top: -9, left: 0, bottom: 1, right: 10, width: 10, height: 10 });
    shared("inleft", { top: 0, left: -9, bottom: 10, right: 1, width: 10, height: 10 });
    shared("inbottom", square(h - 1));
    shared("inright", square(0, w - 1));
    expect(names()).toEqual(["intop", "inleft", "inbottom", "inright"]);
  });
});

describe("sharedRules: the value form", () => {
  it("takes a value of 64 characters starting with a lower-case letter, and not 65, an upper-case start or a quote", () => {
    const longest = `a${"b".repeat(63)}`;
    shared(longest);
    shared(`a${"b".repeat(64)}`);
    shared("Xab");
    shared('a"b');
    shared("9ab");
    expect(names()).toEqual([longest]);
  });

  it("names at most 32 values", () => {
    for (let i = 0; i < 33; i++) shared(`v${i}`);
    const rules = sharedRules(document);
    expect(rules).toHaveLength(32);
    expect(rules.at(-1)).toBe('[data-k-share="v31"]{view-transition-name:k-share-31;view-transition-class:k-share}');
  });

  it("a document with no window names nothing", () => {
    const doc = document.implementation.createHTMLDocument("");
    expect(doc.defaultView).toBeNull();
    const e = doc.createElement("div");
    e.setAttribute("data-k-share", "hero");
    doc.body.append(e);
    expect(sharedRules(doc)).toEqual([]);
  });
});

/** Stands in for the platform: `startViewTransition`, a `view.page` token, and the reduced-motion preference. */
function platform(opts: { page?: string; reduce?: boolean } = {}): void {
  Reflect.defineProperty(document, "startViewTransition", {
    configurable: true,
    value: () => ({ finished: Promise.resolve() }),
  });
  Reflect.defineProperty(window, "getComputedStyle", {
    configurable: true,
    value: () => ({ getPropertyValue: (name: string) => (name === "--k-view-page" ? (opts.page ?? "1") : "") }),
  });
  Reflect.defineProperty(window, "matchMedia", {
    configurable: true,
    value: (q: string) => ({ matches: q === "(prefers-reduced-motion: reduce)" && opts.reduce === true }),
  });
}

describe("movesPage", () => {
  it("runs with the API, a view.page token and motion not preferred reduced", () => {
    platform();
    expect(movesPage(document, true, undefined)).toBe(true);
  });
  it("cuts with no startViewTransition", () => {
    platform();
    Reflect.deleteProperty(document, "startViewTransition");
    expect(movesPage(document, true, true)).toBe(false);
  });
  it("cuts where the platform prefers reduced motion", () => {
    platform({ reduce: true });
    expect(movesPage(document, true, true)).toBe(false);
  });
  it("cuts where view.page is only white space", () => {
    platform({ page: "  " });
    expect(movesPage(document, true, true)).toBe(false);
  });
  it("cuts for a document with no window", () => {
    const doc = document.implementation.createHTMLDocument("");
    Reflect.defineProperty(doc, "startViewTransition", { value: () => ({ finished: Promise.resolve() }) });
    expect(movesPage(doc, true, true)).toBe(false);
  });
});

/** A stand-in `startViewTransition` that runs the update at once and finishes when `finish` is called. */
function transitions() {
  const seen: { arg: unknown; sheets: number; returned: unknown }[] = [];
  let finish = (): void => {};
  const finished = new Promise<void>((resolve) => {
    finish = resolve;
  });
  Reflect.defineProperty(document, "startViewTransition", {
    configurable: true,
    value(arg: unknown) {
      const update: unknown = typeof arg === "function" ? arg : Reflect.get(Object(arg), "update");
      const returned: unknown = typeof update === "function" ? Reflect.apply(update, undefined, []) : undefined;
      seen.push({ arg, sheets: document.adoptedStyleSheets.length, returned });
      return { finished };
    },
  });
  return { seen, finish };
}
const flush = async (): Promise<void> => {
  for (let i = 0; i < 4; i++) await Promise.resolve();
};

describe("viewTransition", () => {
  it("with no API runs the update at once and adds no stylesheet", () => {
    shared("hero");
    let ran = 0;
    viewTransition(document, () => ran++, false);
    expect(ran).toBe(1);
    expect(document.adoptedStyleSheets).toEqual([]);
  });

  it("with no shared element adds no stylesheet, and the update returns nothing to wait for", async () => {
    const t = transitions();
    viewTransition(document, () => undefined, false);
    expect(t.seen.map((s) => [s.sheets, s.returned])).toEqual([[0, undefined]]);
    t.finish();
    await flush();
    expect(document.adoptedStyleSheets).toEqual([]);
  });

  it("names the shared elements in a sheet that lives as long as the transition and keeps the page's other sheets", async () => {
    const own = new CSSStyleSheet();
    document.adoptedStyleSheets = [own];
    shared("hero");
    const t = transitions();
    viewTransition(document, () => undefined, false);
    // A shared element that is no image: nothing to decode, nothing to wait for.
    expect(t.seen.map((s) => [s.sheets, s.returned])).toEqual([[2, undefined]]);
    const added = document.adoptedStyleSheets[1];
    expect(added?.cssRules[0]?.cssText).toContain("k-share-0");
    t.finish();
    await flush();
    expect(document.adoptedStyleSheets).toEqual([own]);
  });

  it("types a move back `back` and another move none where the platform takes types, and passes the update alone where not", () => {
    Reflect.defineProperty(window, "ViewTransition", {
      configurable: true,
      value: class {
        get types(): Set<string> {
          return new Set();
        }
      },
    });
    const t = transitions();
    viewTransition(document, () => undefined, true);
    viewTransition(document, () => undefined, false);
    expect(t.seen.map((s) => Reflect.get(Object(s.arg), "types"))).toEqual([["back"], []]);
    Reflect.deleteProperty(window, "ViewTransition");
    viewTransition(document, () => undefined, true);
    expect(typeof t.seen[2]?.arg).toBe("function");
  });
});
