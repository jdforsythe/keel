/** The flag's shape: see `serverRender`. */
type Render = { on: boolean; work: boolean };

const KEY = Symbol.for("keel.serverRender");

const isRender = (v: unknown): v is Render =>
  typeof v === "object" &&
  v !== null &&
  typeof Reflect.get(v, "on") === "boolean" &&
  typeof Reflect.get(v, "work") === "boolean";

/** The realm's one flag under `Symbol.for("keel.serverRender")`, made on first use. */
const shared = (): Render => {
  const found: unknown = Reflect.get(globalThis, KEY);
  if (isRender(found)) return found;
  const made: Render = { on: false, work: false };
  Reflect.set(globalThis, KEY, made);
  return made;
};

/**
 * Set while the server renders a document (k.task Hydration): a task made then does not run. `work` is set by each
 * `effect` and `task` call made while `on`, so the render unit knows its level has page work (k.runtime Page work).
 * One per realm, as `serverProcess` is: an app's own copy of `@keel/reactive` reads the server's flag.
 */
export const serverRender: Render = shared();
