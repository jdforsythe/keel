// The motion browser fixture (not a test file), shared by the Chromium cases of k.runtime Motion, k.head Page transitions and
// k.motion Choice. It lives in ui's conformance because the app it builds is written with `@keel/ui`. Seed 1337. A project of one `client` deployable `web` over module `m` (e2e-support.ts's `project`, `@keel/*`
// linked), built once per file by the real `keel build`, its `dist/web/` hosted per case on `127.0.0.1` and opened in Chromium.
// Why not `@keel/testing/e2e`'s page verbs: they take Keel ids and read roles, names, text and a few computed styles; they emulate
// no media and read no attribute, animation or platform call, and a project's e2e file may not query the DOM (E1701, which `keel
// build` reports for `test/` files). The clauses observe exactly those, so the conformance file drives Chromium itself through
// `playwright-core` (the package `keel test --e2e` drives, a root devDependency): its context emulates `prefers-reduced-motion`,
// an init script (PROBE) records the platform calls, and `evaluate` reads attributes and animations.
// Each case has its own bound (its `it` timeout) and its own host and browser, both closed in a `finally` when the case ends.
// Times are read in the page by the probe's `now()` (the page's own clock, `performance.now()`), returned from `evaluate`, and
// asserted against the bound the clause states, with the tolerance named where each case asserts it; the test process reads no
// clock. No case sleeps: every wait is a `waitForFunction` or a frame loop with a limit.
import { existsSync, readFileSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join, normalize } from "node:path";
import { type Page, chromium } from "playwright-core";
import { type Run, keel, project } from "../../testing/conformance/e2e-support.ts";
import { type Tree, manifest, rootFiles } from "../../testing/conformance/fixtures/e2e/node-app.ts";

export type { Run };
export const SEED = 1337;

/** `slow` (1000 ms) plays every exit and enter; `page` (300 ms) the page transition; `fade` has no `reduced`, so under reduced motion it does not run. */
export const TOKENS = `import { defineTokens } from '@keel/ui/tokens'
export const tokens = defineTokens({
  color: { ink: '#111111', white: '#ffffff', page: '#f9f9f9' },
  space: { 1: '4px' },
  opacity: { 0: '0', 1: '1' },
  motion: { slow: '1000ms', page: '300ms' },
  ease: { out: 'cubic-bezier(0.2, 0, 0, 1)' },
  keyframes: { fade: { to: { opacity: '0' } }, appear: { from: { opacity: '0' } } },
  view: {
    page: { duration: 'page', ease: 'out', out: 'fade', in: 'appear', back: { out: 'fade', in: 'appear' } },
    share: { duration: 'page', ease: 'out' },
  },
  base: { page: { bg: 'page', fg: 'ink', p: '1' }, focus: 'ink' },
})
`;

const CONTRACT = `import { contract } from '@keel/router/contract'
export const m = contract('m', { 'm.home': { path: '/' }, 'm.b': { path: '/b' }, 'm.c': { path: '/c' } })
`;

const ROUTES = `import { manifest } from '@keel/router'
import Home from './Home.tsx'
import B from './B.tsx'
import { deny } from './deny.guard.ts'
import { m } from './m.contract.ts'
export const routes = manifest(m, {
  'm.home': { component: Home, title: () => 'Home' },
  'm.b': { component: B, title: () => 'B' },
  'm.c': { component: B, title: () => 'C', guard: deny },
})
`;

/** `deny`: a guard that always denies, redirecting to `m.b`; `m.c` is under it. */
const DENY = `import { guard } from '@keel/router'
import { err, keelError } from '@keel/schema'
export const deny = guard({ redirect: 'm.b' }, async () => err(keelError.denied.make({}, 'No')))
`;

/**
 * Home: `m.toggle` removes and restores `m.note` (an `If` branch with `exit` fade, 1000 ms, its text `m.note.t` the signal `label`,
 * which `m.relabel` sets to `Changed`, and an `Input` `m.n` named `n`); `m.rows` holds a `For` over the signal `rows`
 * (`a`, `b`, `c`), each row a `Box` with that `exit` and its item as text, and `m.rows.ac`, `m.rows.acd` and `m.rows.cad` set
 * `rows` to `a c`, `a c d` and `c a d`; the items are `{ id }` keyed `id`, as E1001 refuses a `For` with no `key` field; `m.open` opens the dialog `m.dlg`
 * (`enter` appear and `exit` fade, 1000 ms), whose `m.dlg.close` closes it; `m.hero` is an `Image share="hero"`; `m.to.b` a
 * link to `/b` and `m.to.b.cut` one with `pageTransition={false}`; `m.go.c` calls `navigate` to `/c` (whose guard redirects to
 * `/b`) with `pageTransition: false`, and `m.go.c.plain` with no `pageTransition`.
 */
const HOME = `import { For, If } from '@keel/runtime-dom'
import { signal } from '@keel/reactive'
import { navigate } from '@keel/router'
import { type Infer, s } from '@keel/schema'
import { Box, Button, Heading, Image, Input, Link, Text } from '@keel/ui'
import { Part } from '@keel/ui/aria'
import { m } from './m.contract.ts'
export const Props = s.object({})
export default function Home(_props: Infer<typeof Props>) {
  const when = signal(true)
  const open = signal(false)
  const label = signal('Note')
  const rows = signal([{ id: 'a' }, { id: 'b' }, { id: 'c' }])
  return (
    <Box as="main" id="m.home" direction="column">
      <Heading id="m.home.title" level={1}>Home</Heading>
      <Button id="m.toggle" onClick={() => when.set(!when.get())}>Toggle</Button>
      <If when={when.get()}>
        {() => (
          <Box id="m.note" exit={{ name: 'fade', duration: 'slow', ease: 'out' }}>
            <Text id="m.note.t">{label.get()}</Text>
            <Input id="m.n" name="n" label="N" />
          </Box>
        )}
      </If>
      <Button id="m.relabel" onClick={() => label.set('Changed')}>Relabel</Button>
      <Box id="m.rows" direction="column">
        <For each={rows.get()} key="id">
          {(r) => <Box exit={{ name: 'fade', duration: 'slow', ease: 'out' }}>{r.id}</Box>}
        </For>
      </Box>
      <Button id="m.rows.ac" onClick={() => rows.set([{ id: 'a' }, { id: 'c' }])}>AC</Button>
      <Button id="m.rows.acd" onClick={() => rows.set([{ id: 'a' }, { id: 'c' }, { id: 'd' }])}>ACD</Button>
      <Button id="m.rows.cad" onClick={() => rows.set([{ id: 'c' }, { id: 'a' }, { id: 'd' }])}>CAD</Button>
      <Button id="m.open" onClick={() => open.set(true)}>Open</Button>
      <Part
        id="m.dlg"
        role="dialog"
        labelledBy="m.dlg.title"
        open={open.get()}
        onDismiss={() => open.set(false)}
        enter={{ name: 'appear', duration: 'slow', ease: 'out' }}
        exit={{ name: 'fade', duration: 'slow', ease: 'out' }}
        children={() => (
          <Box id="m.dlg.body" direction="column">
            <Heading id="m.dlg.title" level={2}>Dialog</Heading>
            <Button id="m.dlg.close" onClick={() => open.set(false)}>Close</Button>
          </Box>
        )}
      />
      <Image id="m.hero" src="/keel-mark.svg" alt="Hero" share="hero" />
      <Link id="m.to.b" to={m.href('m.b')}>To B</Link>
      <Link id="m.to.b.cut" to={m.href('m.b')} pageTransition={false}>To B, cut</Link>
      <Button id="m.go.c" onClick={() => navigate(m.href('m.c'), { pageTransition: false })}>To C, cut</Button>
      <Button id="m.go.c.plain" onClick={() => navigate(m.href('m.c'))}>To C</Button>
    </Box>
  )
}
`;

/** B: `m.b.hero`, an `Image share="hero"`, and `m.to.home`, a link to `/`. */
const B = `import { type Infer, s } from '@keel/schema'
import { Box, Heading, Image, Link } from '@keel/ui'
import { m } from './m.contract.ts'
export const Props = s.object({})
export default function B(_props: Infer<typeof Props>) {
  return (
    <Box as="main" id="m.b" direction="column">
      <Heading id="m.b.title" level={1}>B</Heading>
      <Image id="m.b.hero" src="/keel-mark.svg" alt="Hero" share="hero" />
      <Link id="m.to.home" to={m.href('m.home')}>To home</Link>
    </Box>
  )
}
`;

const MARK =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 8 8" width="64" height="64"><rect width="8" height="8" fill="#111111"/></svg>\n';

/**
 * The init script every fixture page gets before any script of the app: `window.__k` holds `calls` (each
 * `document.startViewTransition` call: `form` `fn` for the update alone or `obj`, its `types`, the page times its update
 * started and resolved, and `before` and `after` them each `[data-k-share]` element's id, value, computed `view-transition-name`
 * and whether it has a `style` attribute), `closes` (the time of each `HTMLDialogElement.close()`), `decodes` (the id and time of each
 * `HTMLImageElement.decode()`; with `window.__kDecode` `never` set first the promise never settles, with `now` it resolves at once) and `bodyMotion` (`<html>`'s
 * `data-k-motion` when the parser has inserted `<body>`, read in the first mutation callback that sees it, before any deferred
 * or module script runs) and `bodyMain` (whether a `main` was rendered by then). `flush()` awaits 50 microtasks and no task: a commit's own microtasks, no frame. `watch(el, t0)`
 * reads `el` once now and then once per animation frame (at most 600, 10 s at 60 Hz) until it is out of the document or has no
 * `data-k-exiting`, resolving each frame's time since `t0`, `connected`, `exiting`, `inert`, computed `display` and `position`, and
 * `getBoundingClientRect()`'s `x`, `y`, `width` and `height`. `now()` is the page's clock, `performance.now()`.
 */
export const PROBE = `(() => {
  const k = { calls: [], closes: [], decodes: [], bodyMotion: undefined }
  k.now = () => performance.now()
  k.flush = async () => { for (let i = 0; i < 50; i++) await Promise.resolve() }
  k.shares = () => Array.from(document.querySelectorAll('[data-k-share]')).map((e) => ({ id: e.id, share: e.getAttribute('data-k-share'), name: getComputedStyle(e).viewTransitionName, style: e.hasAttribute('style') }))
  k.watch = (el, t0) => new Promise((resolve) => {
    const frames = []
    const step = () => {
      const on = el.isConnected
      const r = el.getBoundingClientRect()
      const f = { t: performance.now() - t0, connected: on, exiting: el.hasAttribute('data-k-exiting'), inert: el.inert, display: on ? getComputedStyle(el).display : 'none', position: on ? getComputedStyle(el).position : '', rect: { x: r.x, y: r.y, width: r.width, height: r.height } }
      frames.push(f)
      if (!on || !f.exiting || frames.length > 600) resolve(frames)
      else requestAnimationFrame(step)
    }
    step()
  })
  Object.defineProperty(window, '__k', { value: k })
  const svt = Document.prototype.startViewTransition
  if (typeof svt === 'function')
    Document.prototype.startViewTransition = function (arg) {
      const fn = typeof arg === 'function'
      const rec = { form: fn ? 'fn' : 'obj', types: fn || arg === undefined || arg.types === undefined ? [] : Array.from(arg.types), start: -1, end: -1, before: [], after: [] }
      k.calls.push(rec)
      const update = fn ? arg : arg === undefined ? undefined : arg.update
      const wrapped = async () => {
        rec.start = performance.now()
        rec.before = k.shares()
        if (typeof update === 'function') await update()
        rec.end = performance.now()
        rec.after = k.shares()
      }
      return svt.call(this, fn ? wrapped : { ...arg, update: wrapped })
    }
  const close = HTMLDialogElement.prototype.close
  HTMLDialogElement.prototype.close = function (...a) {
    k.closes.push(performance.now())
    return close.apply(this, a)
  }
  const decode = HTMLImageElement.prototype.decode
  HTMLImageElement.prototype.decode = function () {
    k.decodes.push({ id: this.id, at: performance.now() })
    return window.__kDecode === 'never' ? new Promise(() => undefined) : window.__kDecode === 'now' ? Promise.resolve() : decode.call(this)
  }
  new MutationObserver((_r, obs) => {
    if (document.body !== null && k.bodyMotion === undefined) {
      k.bodyMotion = document.documentElement.getAttribute('data-k-motion')
      k.bodyMain = document.querySelector('main') !== null
      obs.disconnect()
    }
  }).observe(document, { childList: true, subtree: true })
})()
`;

/** The fixture project: root files with the motion tokens, the module and the mark. */
export const motionApp = (): Tree => ({
  ...rootFiles("{ web: { modules: ['m'], adapter: 'client' } }"),
  "tokens.ts": TOKENS,
  "public/keel-mark.svg": MARK,
  "modules/m/module.ts": manifest("m"),
  "modules/m/m.contract.ts": CONTRACT,
  "modules/m/routes.ts": ROUTES,
  "modules/m/deny.guard.ts": DENY,
  "modules/m/Home.tsx": HOME,
  "modules/m/B.tsx": B,
});

/** `keel build` of the fixture in a new folder (e2e-support.ts bounds the child); its `dist/web/` is what the cases serve. */
export const buildMotion = (): { dir: string; run: Run } => {
  const dir = project(motionApp());
  return { dir, run: keel(dir, ["build"]) };
};

const TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript",
  ".mjs": "text/javascript",
  ".css": "text/css",
  ".svg": "image/svg+xml",
  ".json": "application/json",
};

/**
 * Serves `dir/dist/web/` on `127.0.0.1` at a port the OS gives, as a static host serves a `client` deployable: a file by its path,
 * else `index.html`, with `csp.txt` as the `content-security-policy` header when the build wrote one. Resolves its origin and `close`.
 */
export const host = (dir: string): Promise<{ origin: string; close: () => Promise<void> }> => {
  const root = join(dir, "dist", "web");
  const csp = existsSync(join(root, "csp.txt")) ? readFileSync(join(root, "csp.txt"), "utf8").trim() : undefined;
  const server = createServer((req, res) => {
    const path = decodeURIComponent(new URL(req.url ?? "/", "http://127.0.0.1").pathname);
    const file = join(root, normalize(path));
    const hit = file.startsWith(root) && existsSync(file) && statSync(file).isFile() ? file : join(root, "index.html");
    const headers: Record<string, string> = { "content-type": TYPES[extname(hit)] ?? "application/octet-stream" };
    if (csp !== undefined && hit.endsWith(".html")) headers["content-security-policy"] = csp;
    res.writeHead(200, headers);
    res.end(readFileSync(hit));
  });
  return new Promise((resolve) => {
    server.listen(0, "127.0.0.1", () => {
      const at = server.address();
      const port = typeof at === "object" && at !== null ? at.port : 0;
      resolve({
        origin: `http://127.0.0.1:${port}`,
        close: () =>
          new Promise<void>((done) => {
            server.closeAllConnections();
            server.close(() => done());
          }),
      });
    });
  });
};

export const BOUND = 8000;
export type Options = {
  readonly reducedMotion?: "reduce" | "no-preference";
  readonly init?: string;
  readonly cookie?: { readonly name: string; readonly value: string };
};

/**
 * One case's browser and server: hosts the build, launches Chromium (`playwright-core`, the package `keel test --e2e` drives) with
 * `reducedMotion`, the probe and `init` as init scripts, opens `path`, waits for its `main` and runs `fn`; the browser and the host
 * are closed whatever `fn` does, so nothing of the case outlives it.
 */
export async function withPage(
  dir: string,
  path: string,
  options: Options,
  fn: (page: Page) => Promise<void>,
): Promise<void> {
  const served = await host(dir);
  const browser = await chromium.launch();
  try {
    const context = await browser.newContext({ reducedMotion: options.reducedMotion ?? "no-preference" });
    if (options.cookie !== undefined) await context.addCookies([{ ...options.cookie, url: served.origin }]);
    await context.addInitScript(PROBE);
    if (options.init !== undefined) await context.addInitScript(options.init);
    const page = await context.newPage();
    await page.goto(served.origin + path);
    await page.waitForFunction(() => document.querySelector("main") !== null, undefined, { timeout: BOUND });
    await fn(page);
  } finally {
    await browser.close();
    await served.close();
  }
}

export type Share = {
  readonly id: string;
  readonly share: string | null;
  readonly name: string;
  readonly style: boolean;
};
export type Call = {
  readonly form: string;
  readonly types: readonly string[];
  readonly start: number;
  readonly end: number;
  readonly before: readonly Share[];
  readonly after: readonly Share[];
};
export type Probe = {
  readonly calls: readonly Call[];
  readonly closes: readonly number[];
  readonly decodes: readonly { readonly id: string; readonly at: number }[];
  readonly bodyMotion: string | null | undefined;
  readonly bodyMain: boolean;
};
const isProbe = (v: unknown): v is Probe =>
  typeof v === "object" &&
  v !== null &&
  Array.isArray(Reflect.get(v, "calls")) &&
  Array.isArray(Reflect.get(v, "closes"));
/** The probe's records, read through JSON. */
export const probe = async (page: Page): Promise<Probe> => {
  const got: unknown = await page.evaluate(() => JSON.parse(JSON.stringify(Reflect.get(window, "__k"))));
  if (!isProbe(got)) throw new Error("no probe on the page");
  return got;
};

export type Rect = { readonly x: number; readonly y: number; readonly width: number; readonly height: number };
export type Frame = {
  readonly t: number;
  readonly connected: boolean;
  readonly exiting: boolean;
  readonly inert: boolean;
  readonly display: string;
  readonly position: string;
  readonly rect: Rect;
};
/** `window.__k` as the probe writes it (a type only: page code reads it with `const k: K = Reflect.get(window, "__k")`). */
export type K = Probe & {
  now(): number;
  flush(): Promise<void>;
  watch(el: Element, t0: number): Promise<Frame[]>;
};
