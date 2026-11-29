// @vitest-environment happy-dom
// k.head Page transitions: when the router runs a navigation inside `startViewTransition`, typed `back` going back,
// and the shared elements it names. The platform's API is stood in for; happy-dom has none.
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { appContract, control, idOf, now, resetObservations, settle, start } from "../conformance/fixtures.ts";
import { movesPage } from "../src/internal/movesPage.ts";
import { sharedRules } from "../src/internal/sharedRules.ts";

const calls: (readonly string[])[] = [];
/** A few turns of the event loop, for the navigation and its transition to settle. */
const loaded = async (): Promise<void> => {
  for (let i = 0; i < 5; i++) await new Promise((r) => setTimeout(r, 0));
  await settle();
};
let style: HTMLStyleElement | null = null;
const markPage = (): void => {
  style = document.createElement("style");
  style.textContent = ":root{--k-view-page:1}";
  document.head.append(style);
};

beforeEach(() => {
  resetObservations();
  calls.length = 0;
  Reflect.defineProperty(document, "startViewTransition", {
    configurable: true,
    value(o: (() => void) | { update: () => void; types: string[] }) {
      if (typeof o === "function") {
        calls.push(["untyped"]);
        o();
      } else {
        calls.push(o.types);
        o.update();
      }
      return { finished: Promise.resolve() };
    },
  });
  // The platform's ViewTransition, with `types`.
  Reflect.defineProperty(window, "ViewTransition", {
    configurable: true,
    value: class {
      get types(): Set<string> {
        return new Set();
      }
    },
  });
});
afterEach(() => {
  Reflect.deleteProperty(document, "startViewTransition");
  Reflect.deleteProperty(window, "ViewTransition");
  style?.remove();
  style = null;
  document.documentElement.removeAttribute("data-k-motion");
});

describe("movesPage", () => {
  it("needs the API, the tokens' view.page and motion not reduced; another route, or pageTransition true", () => {
    expect(movesPage(document, true, undefined)).toBe(false);
    markPage();
    expect(movesPage(document, true, undefined)).toBe(true);
    expect(movesPage(document, true, false)).toBe(false);
    expect(movesPage(document, false, undefined)).toBe(false);
    expect(movesPage(document, false, true)).toBe(true);
    expect(movesPage(null, true, true)).toBe(false);
    document.documentElement.setAttribute("data-k-motion", "reduce");
    expect(movesPage(document, true, true)).toBe(false);
  });
});

describe("the router in a page transition", () => {
  it("runs a navigation to another route inside one, commits in it, and types a move back `back`", async () => {
    markPage();
    const app = await start("/", { render: true });
    await app.router.navigate(appContract.href("app.ordersList"));
    await loaded();
    expect(now(app.router)).toMatchObject({ id: "app.ordersList" });
    expect(calls).toEqual([[]]);
    await app.router.navigate(appContract.href("app.home"), { pageTransition: false });
    await settle();
    expect(now(app.router)).toMatchObject({ id: "app.home" });
    expect(calls.length).toBe(1);
    app.history.back();
    await loaded();
    expect(now(app.router)).toMatchObject({ id: "app.ordersList" });
    expect(calls[1]).toEqual(["back"]);
    app.stop();
  });

  it("passes the update alone where the platform takes no transition types", async () => {
    markPage();
    Reflect.deleteProperty(window, "ViewTransition");
    const app = await start("/", { render: true });
    await app.router.navigate(appContract.href("app.ordersList"));
    await loaded();
    expect(now(app.router)).toMatchObject({ id: "app.ordersList" });
    expect(calls).toEqual([["untyped"]]);
    app.stop();
  });

  it("cuts with no view.page in the tokens", async () => {
    const app = await start("/", { render: true });
    await app.router.navigate(appContract.href("app.ordersList"));
    await settle();
    expect(now(app.router)).toMatchObject({ id: "app.ordersList" });
    expect(calls).toEqual([]);
    app.stop();
  });
});

/** A click on a link in `host` to `href`, written as a `Link` with `pageTransition` writes it. */
const clickLink = (host: HTMLElement, href: string, pageTransition?: boolean): void => {
  const a = document.createElement("a");
  a.setAttribute("href", href);
  if (pageTransition !== undefined) a.setAttribute("data-k-page-transition", String(pageTransition));
  host.append(a);
  a.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, button: 0 }));
  a.remove();
};

describe("a navigation's pageTransition option", () => {
  it("a guard's redirect carries the navigation's pageTransition: false", async () => {
    markPage();
    const app = await start("/", { render: true });
    control.gate = false;
    await app.router.navigate(appContract.href("app.secretShow", { id: idOf("o1") }), { pageTransition: false });
    await loaded();
    expect(now(app.router)).toMatchObject({ id: "app.login" });
    expect(calls).toEqual([]);
    control.gate = true;
    app.stop();
  });

  it("a Link's pageTransition is its click's navigation's: false cuts, true runs one where the page stays", async () => {
    markPage();
    const app = await start("/", { render: true });
    clickLink(app.host, "/orders", false);
    await loaded();
    expect(now(app.router)).toMatchObject({ id: "app.ordersList" });
    expect(calls).toEqual([]);
    clickLink(app.host, "/orders?page=2");
    await loaded();
    expect(calls).toEqual([]);
    clickLink(app.host, "/orders?page=3", true);
    await loaded();
    expect(calls).toEqual([[]]);
    clickLink(app.host, "/");
    await loaded();
    expect(now(app.router)).toMatchObject({ id: "app.home" });
    expect(calls).toEqual([[], []]);
    app.stop();
  });

  it("a guard's redirect carries a Link's pageTransition: false", async () => {
    markPage();
    const app = await start("/", { render: true });
    control.gate = false;
    clickLink(app.host, "/secret/o1", false);
    await loaded();
    expect(now(app.router)).toMatchObject({ id: "app.login" });
    expect(calls).toEqual([]);
    await app.router.navigate(appContract.href("app.home"), { pageTransition: false });
    await loaded();
    clickLink(app.host, "/secret/o1");
    await loaded();
    expect(now(app.router)).toMatchObject({ id: "app.login" });
    expect(calls).toEqual([[]]);
    control.gate = true;
    app.stop();
  });
});

describe("sharedRules", () => {
  it("names each value in the viewport once, with the class k-share, and skips one out of view", () => {
    const at = (top: number) => ({ top, left: 0, bottom: top + 10, right: 10, width: 10, height: 10 });
    const box = (v: string, top: number): HTMLElement => {
      const e = document.createElement("img");
      e.setAttribute("data-k-share", v);
      Reflect.defineProperty(e, "getBoundingClientRect", { value: () => at(top) });
      document.body.append(e);
      return e;
    };
    const els = [box("recipe.7", 0), box("recipe.7", 20), box("recipe.8", 30), box("far", 100000)];
    expect(sharedRules(document)).toEqual([
      '[data-k-share="recipe.7"]{view-transition-name:k-share-0;view-transition-class:k-share}',
      '[data-k-share="recipe.8"]{view-transition-name:k-share-1;view-transition-class:k-share}',
    ]);
    for (const e of els) e.remove();
  });
});
