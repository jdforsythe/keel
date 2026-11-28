// The app and process harness of requestRejections.test.ts and requestRejections.property.test.ts (k.deploy Process,
// k.server Log): an app whose loader, action, guard, API route, live stream and component each fail at a chosen point
// of the request's life, a recorder in place of the process's `uncaughtException` and `unhandledRejection` listeners
// that hands each event to the production entry's own listeners (`onUncaught`, with a counting `then` in place of the
// drain and the rejection count), and a contact value posted as `.pii()` input that the failures carry in their thrown text.
import { createCtx } from "@keel/ctx";
import { action, guard, loader, manifest, routeTable } from "@keel/router";
import { contract } from "@keel/router/contract";
import { ok, s } from "@keel/schema";
import { createApp, topology } from "../src/index.ts";
import { onUncaught } from "../src/internal/onUncaught.ts";

export const SEED = 1337;
/** The `.pii('contact')` value every action posts and every failure's thrown text holds. */
export const CONTACT = "ada.lovelace@example.com";
export const SITES = ["loader", "action", "guard", "api", "live", "component"] as const;
export type Site = (typeof SITES)[number];
/** When a failure lands: a throw before any await, a rejection after `n` microtasks, or after an `ms` timer. */
export type When =
  | { readonly kind: "sync" }
  | { readonly kind: "ticks"; readonly n: number }
  | { readonly kind: "timer"; readonly ms: number };

const EVENTS = ["uncaughtException", "unhandledRejection"] as const;
type Event = (typeof EVENTS)[number];
type Fn = (...args: never[]) => void;
const listenersOf = (event: Event): readonly Fn[] =>
  event === "uncaughtException" ? process.listeners("uncaughtException") : process.listeners("unhandledRejection");
const drop = (event: Event, fn: Fn): void => {
  Reflect.apply(process.off, process, [event, fn]);
};
const add = (event: Event, fn: (e: unknown) => void): void => {
  if (event === "uncaughtException") process.on("uncaughtException", fn);
  else process.on("unhandledRejection", fn);
};

const boom = (): Error => new Error(`refused ${CONTACT}`);

/** Fail at `when`: the returned promise rejects, or the call throws for `sync`. */
export function failAt(when: When): Promise<never> {
  if (when.kind === "sync") throw boom();
  if (when.kind === "timer") return new Promise((_, reject) => setTimeout(() => reject(boom()), when.ms));
  let p: Promise<void> = Promise.resolve();
  for (let i = 0; i < when.n; i++) p = p.then(() => undefined);
  return p.then(() => Promise.reject(boom()));
}

/** Start a failure at `when` that nobody awaits (`void`): the floating rejection a library's code can leave. */
export function floatAt(when: When): void {
  if (when.kind === "sync") {
    void Promise.reject(boom());
    return;
  }
  void failAt(when);
}

/**
 * The process side: the production entry's listeners (`onUncaught`, json format, not dev) installed once and taken
 * off the process, and `swap()`, which puts a recorder in place of every listener of the two events (the test
 * runner's own too) until `restore()`. Each event the recorder sees goes to the entry's listener; `stops` counts the
 * entry's `then` for an exception (in `server.mjs`, the drain and exit 1) and `rejections` its `then` for a rejection
 * (the count toward the unhealthy mark; the process serves on).
 */
export function processSide() {
  const records: string[] = [];
  const seen: Event[] = [];
  let stops = 0;
  let rejections = 0;
  const before = new Map(EVENTS.map((e) => [e, listenersOf(e)]));
  // The production entry drains on an exception and counts a rejection (k.deploy Process): `stops` and `rejections`.
  onUncaught(
    { format: "json", write: (l) => void records.push(l) },
    "/srv/app/artifacts",
    () => false,
    (kind) => {
      if (kind === "exception") stops++;
      else rejections++;
    },
  );
  const entry = new Map<Event, Fn>();
  for (const event of EVENTS)
    for (const fn of listenersOf(event))
      if (!before.get(event)?.includes(fn)) {
        entry.set(event, fn);
        drop(event, fn);
      }
  let saved = new Map<Event, readonly Fn[]>();
  const recorder = (event: Event) => (e: unknown) => {
    seen.push(event);
    const fn = entry.get(event);
    if (fn !== undefined) Reflect.apply(fn, process, [e]);
  };
  const recorders = new Map(EVENTS.map((e) => [e, recorder(e)]));
  return {
    records,
    seen,
    stops: () => stops,
    rejections: () => rejections,
    installed: () => entry.size,
    swap(): void {
      saved = new Map(EVENTS.map((e) => [e, listenersOf(e)]));
      for (const event of EVENTS) {
        for (const fn of saved.get(event) ?? []) drop(event, fn);
        const r = recorders.get(event);
        if (r !== undefined) add(event, r);
      }
    },
    restore(): void {
      for (const event of EVENTS) {
        const r = recorders.get(event);
        if (r !== undefined) drop(event, r);
        for (const fn of saved.get(event) ?? []) Reflect.apply(process.on, process, [event, fn]);
      }
    },
    clear(): void {
      records.length = 0;
      seen.length = 0;
      stops = 0;
      rejections = 0;
    },
  };
}

const Out = s.object({});
const Contact = s.object({ email: s.string().pii("contact") });
const apiC = contract("api", {
  "api.l": { method: "GET", path: "/api/l", output: Out },
  "api.g": { method: "GET", path: "/api/g", output: Out },
  "api.v": { method: "GET", path: "/api/v", output: Out, events: true },
  "api.f": { method: "GET", path: "/api/f", output: Out },
  "api.ok": { method: "GET", path: "/api/ok", output: Out },
});
const appC = contract("app", {
  "app.l": { path: "/l" },
  "app.a": { path: "/a" },
  "app.c": { path: "/c" },
  "app.f": { path: "/f" },
  "app.ok": { path: "/ok" },
});

/**
 * An app in `production` whose routes fail at `when`: `app.l`'s loader, `app.a`'s action, `api.g`'s guard, `api.l`'s
 * loader, `api.v`'s live stream after its first event; `app.c`'s component throws while it renders (a
 * component is synchronous: its later failures are floating ones); `app.f`'s component and `api.f`'s
 * loader each leave a floating failure at `when` and answer as if nothing failed; `app.ok` and `api.ok` never fail.
 */
export async function failingApp(when: When) {
  const lines: string[] = [];
  const main = (): Node => document.createElement("main");
  const routes = routeTable(
    manifest(apiC, {
      "api.l": { loader: loader(apiC, "api.l", {}, async () => failAt(when)) },
      "api.g": {
        guard: guard({}, async () => failAt(when)),
        loader: loader(apiC, "api.g", {}, async () => ok({})),
      },
      "api.v": {
        loader: loader(apiC, "api.v", {}, async function* () {
          yield ok({});
          await failAt(when);
        }),
      },
      "api.f": {
        loader: loader(apiC, "api.f", {}, async () => {
          floatAt(when);
          return ok({});
        }),
      },
      "api.ok": { loader: loader(apiC, "api.ok", {}, async () => ok({})) },
    }),
    manifest(appC, {
      "app.l": { component: main, loader: loader(appC, "app.l", { output: Out }, async () => failAt(when)) },
      "app.a": { component: main, POST: action(appC, "app.a", { input: Contact }, async () => failAt(when)) },
      "app.c": {
        component: (): Node => {
          throw new Error(`refused ${CONTACT}`);
        },
      },
      "app.f": {
        component: () => {
          floatAt(when);
          return main();
        },
      },
      "app.ok": { component: main },
    }),
  );
  const app = await createApp({
    topology: topology({ web: { modules: ["api", "app"], adapter: "node" } }),
    routes,
    ctx: createCtx({ mode: "sim", seed: SEED }),
    mode: "production",
    log: { format: "json", write: (l) => void lines.push(l) },
  });
  return { app, lines };
}

/** The request that reaches `site`'s failing route. */
export function requestTo(site: Site | "floating-page" | "floating-api" | "page-ok" | "api-ok"): Request {
  const at = (p: string, init: RequestInit = {}): Request => new Request(`http://localhost${p}`, init);
  switch (site) {
    case "loader":
      return at("/l");
    case "action":
      return at("/a", {
        method: "POST",
        headers: { accept: "application/json", "content-type": "application/json", origin: "http://localhost" },
        body: JSON.stringify({ email: CONTACT }),
      });
    case "guard":
      return at("/api/g");
    case "api":
      return at("/api/l");
    case "live":
      return at("/api/v", { headers: { accept: "text/event-stream" } });
    case "component":
      return at("/c");
    case "floating-page":
      return at("/f");
    case "floating-api":
      return at("/api/f");
    case "page-ok":
      return at("/ok");
    case "api-ok":
      return at("/api/ok");
  }
}

/** Wait past every failure a `When` schedules (timers up to 20 ms, then the microtasks Node needs to report). */
export const settled = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 40));
