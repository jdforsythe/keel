/** The mark's shape: see `serverProcess`. */
type Mark = { on: boolean; here: () => boolean; apps: Set<() => boolean>; message: string };

const KEY = Symbol.for("keel.serverProcess");

/**
 * The realm's one mark, made on first use: a `WeakMap` under `Symbol.for("keel.serverProcess")` keyed by the global
 * object, so every copy of `@keel/reactive` reads the same mark.
 */
const shared = (): Mark => {
  const found: unknown = Reflect.get(globalThis, KEY);
  const marks: WeakMap<object, Mark> = found instanceof WeakMap ? found : new WeakMap<object, Mark>();
  Reflect.set(globalThis, KEY, marks);
  const kept = marks.get(globalThis);
  if (kept !== undefined) return kept;
  const apps = new Set<() => boolean>();
  const made: Mark = { on: false, here: () => [...apps].some((inRequest) => inRequest()), apps, message: "" };
  marks.set(globalThis, made);
  return made;
};

/**
 * Where no page runs, so a task is refused (k.task Where it runs, E1209): `on` once a process is marked (a server
 * entry, `keel dev`'s server side, the `keel` CLI before it loads app code), and `here()` while code runs in a
 * server's own work: a request of any app in `apps`, the request context each `createApp` adds and takes off on
 * `close()`, so a process that also renders a client (a test) can tell them apart and a later app replaces none. `message` is E1209's text, set by what marks the process, so the browser bundle holds none. One per realm:
 * every copy of `@keel/reactive` a bundler's module graph evaluates (a build's, `keel dev`'s) reads the same mark.
 */
export const serverProcess: Mark = shared();
