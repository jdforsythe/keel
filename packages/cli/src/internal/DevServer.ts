/** The part of the project's Vite dev server `keel dev` drives, narrowed at runtime from what `createServer` returns. */
export type DevServer = {
  /** The project's Vite version. */
  readonly version: string;
  /** `config.server.port` as Vite resolved it: the given port, the config's `server.port`, or Vite's default. */
  readonly port: unknown;
  /** `config.server.host` as Vite resolved it: `--host` when given, else the config's own, else undefined. */
  readonly host: unknown;
  listen(): Promise<unknown>;
  /** Listens on `127.0.0.1:<port>` too, with the same request and upgrade handlers, and closes with the server. */
  loopback(port: number): Promise<void>;
  close(): Promise<unknown>;
  printUrls(): void;
  /** Writes a line through Vite's logger. */
  info(message: string): void;
  /** Vite's terminal shortcuts (a no-op when the server has none or stdin is not a TTY). */
  shortcuts(): void;
  /** Evaluate a module through Vite's SSR loader: `keel dev` loads the dev apps at its start (k.task Where it runs). */
  load(id: string): Promise<unknown>;
  /** Calls `listener` with the event (`add`, `change`, `unlink`, ...) and absolute path of each change its watcher sees. */
  onChange(listener: (event: string, file: string) => void): void;
  /** Adds files to its watcher (a linked package's, outside the root). */
  watch(files: readonly string[]): void;
  /**
   * Hands the Keel plugin `keel dev`'s derivation of the root project's `routes.json` entries, or `undefined` when a
   * refresh derived none (the plugin's `api.derivedRoutes`); nothing without the plugin.
   */
  derivedRoutes(routes: Readonly<Record<string, unknown>> | undefined): void;
  /**
   * Tells the Keel plugin, before `listen`, that `keel dev` derives `routes.json` from its start (the plugin's
   * `api.ownRoutes`), so the plugin evaluates the tokens alone; nothing without the plugin.
   */
  ownRoutes(): void;
  /** Hands the Keel plugin the problem lines of each refresh's evaluation (`api.derivedProblems`); nothing without it. */
  derivedProblems(lines: readonly string[]): void;
};
