/** The mark's shape: see `serverProcess`. */
type Mark = { on: boolean; here: () => boolean; message: string };

const KEY = Symbol.for("keel.serverProcess");

const isMark = (v: unknown): v is Mark =>
  typeof v === "object" &&
  v !== null &&
  typeof Reflect.get(v, "on") === "boolean" &&
  typeof Reflect.get(v, "here") === "function";

/** The realm's one mark under `Symbol.for("keel.serverProcess")`, made on first use. */
const shared = (): Mark => {
  const found: unknown = Reflect.get(globalThis, KEY);
  if (isMark(found)) return found;
  const made: Mark = { on: false, here: () => false, message: "" };
  Reflect.set(globalThis, KEY, made);
  return made;
};

/**
 * Where no page runs, so a task is refused (k.task Where it runs, E1209): `on` once a process is marked (a server
 * entry, `keel dev`'s server side, the `keel` CLI before it loads app code), and `here()` while code runs in a
 * server's own work (a request `createApp` serves), which a process that also renders a client (a test) can tell
 * apart. `message` is E1209's text, set by what marks the process, so the browser bundle holds none. One per realm:
 * every copy of `@keel/reactive` a bundler's module graph evaluates (a build's, `keel dev`'s) reads the same mark.
 */
export const serverProcess: Mark = shared();
