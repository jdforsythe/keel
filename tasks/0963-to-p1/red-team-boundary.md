# Red team: the server and browser boundary (RFC 0251, `lane-r-boundary`)

Area: k.boundary, k.bundle, k.packages, k.host Globals (E1004, E1007, E1008, E1010, E1017, E1163 to E1178, E1763). Personas: A2 (the product engineer an agent works for), A3 (a team installing a library it did not write), L3 (a library author). Severity: high (a guarantee breaks silently), medium (the spec and the check disagree, or a copy path skips the scan), low (a trap the spec already states or a limit).

## How the forms ran

`keel check` then `keel build` ran as the lane's own conformance runs them: `node packages/cli/src/bin.ts <command> --format=json` over a temp project made by `boundary-support.ts` (`nodeTree('node')`, `@keel/*` and `vite` linked to the lane's folders, read only). Each form is one project in a fresh temp folder, one process at a time, each bounded by the helper's 600 s timeout, removed after. Bundles were searched for a canary string in every file of `dist/` but `server.mjs` and its map. The lane's files were read and never written; nothing was built inside the worktree. No browser and no server ran: forms that need a request are unrun.

## Forms refused, and forms that passed

| Form | Result | Code |
| --- | --- | --- |
| `X.Server.ts`, `x.server.mts`, `x.SERVER.ts`, `x.server.client.ts`, `.server.ts`, `cfg.server` imported from a component | refused | E1004 |
| `./DB.server.ts` for `db.server.ts` | refused | E1010 |
| a plain `db.ts` re-exporting a server file; a barrel `index.ts` | refused | E1004 (E1752 beside it) |
| `#db` in `package.json` `imports`, a tsconfig `paths` alias, `import.meta.glob` | refused | E1576, E1751, E1751 |
| computed `import()` of a `*.server.ts` file | passes check with W1608, no byte in the bundle | W1608 |
| `new URL('./keys.server.json', import.meta.url)`, `import ... with { type: 'json' }`, `?url`, `?inline`, `?raw` | refused | E1004 (E1751 beside `?raw`, `?inline`) |
| `new URL` with a computed or template path | refused | E1457 |
| `?worker`, `?sharedworker`, `new Worker(new URL(...))`, a worker importing a server file or `keys.server.json` | refused | E1763 |
| CSS `url()` to `keys.server.json`, CSS `@import` of `s.server.css` | refused | E1825 |
| symlink `link.ts` to `db.server.ts`, imported by a component | passes, canary absent (the real path is stubbed) | none |
| `#x`, `?.ts`, `?`, `//`, `./../a/`, `%2E` forms of a server specifier | refused | E1004, E1751, E1049 |
| `x.server/index.ts`, `x.server/server.ts` (a folder named `x.server`) | passes, canary in `dist/api/assets/entry-*.js` | none (finding 4) |
| `public/keys.server.json` | passes, file copied to `dist/api/keys.server.json` | none (finding 3) |
| `shared/util.ts`, `util.ts`, `modules/shared/util.ts` imported from a component | passes, canary in the entry chunk; from `routes.ts` only, stubbed | none (finding 6) |
| `process.env.KEEL_SECRET` in a page; `import.meta.env.KEEL_SECRET`; `{ ...process.env }` via `define` | refused | E1759, E1751, E1007 |
| vite config `define` or `envPrefix: 'KEEL_'`, with or without a read of the value | refused at `configResolved` | E1007 (environment config) |
| a `KEEL_*` value in a JSON imported by a component; raw value written by a project plugin | refused | E1007 (environment value) |
| the same value base64 encoded by a project plugin | passes, `S0VFTFNFQ1JF...` in `entry-*.js` | none (finding 5) |
| a `define`d name `__S__`, with or without `declare const __S__: string` | refused | E1763 |
| a static loader returning `process.env.KEEL_SECRET`, also by `'KEEL_' + 'SECRET'` | passes, value absent from `dist/` (no environment at prerender) | none |
| `build.sourcemap` true, `'inline'`, `'hidden'`; `minify: false`; `manifest`; `assetsInlineLimit`; `resolve.alias` | passes, no server canary in any file | none |
| `publicDir: 'modules'` in the vite config | passes, five server-only sources copied to `dist/api/a/` | none (finding 3) |
| a `KEEL_*` value in `public/cfg.txt` or `public/cfg.json` | passes, `dist/api/cfg.txt` holds it | none (finding 3) |
| a stubbed server file imported by `routes.ts`: value at top level, `instanceof`, `new`, a `.guard.` file | passes, no canary | none |
| a type-only import of a server file; `typeof import('./x.server.ts')` | passes, erased | none |
| a `.guard.ts` imported by a component; side-effect `import './x.server.ts'`; `export ... from`; `import()` | refused | E1004 (E1456, W1608 beside `import()`) |
| `typeof window` around a stubbed value in `routes.ts` | refused | E1252 |
| undeclared plain package; declared `server` and reached from the browser; undeclared package behind a declared one | refused | E1175 |
| declared client package importing `node:fs` | check passes, build refused | E1007 |
| declared package re-exporting a package its `package.json` does not list; the same under its own `node_modules` | check passes, build refused | E1017 |
| declared package naming `@keel/schema` in `dependencies` | refused | E1178 |
| declared package importing `@keel/store` and `@keel/ctx` with no `dependencies` entry | passes check and build, kernel code called from it | none (finding 1) |
| `browser` field of a declared package swapping in a file that imports `node:fs` | passes, field ignored, no canary of the swapped file | none |
| `vite build` alone, `--mode test`, `--ssr`, `KEEL_TEST=1`, `KEEL_TESTING=1`, `NODE_ENV=test`, over a project `keel check` refuses | refused | E1017 |
| `keel build` with `KEEL_TEST`, `KEEL_TESTING` or `KEEL_FROZEN` set over the same project | refused | E1175 |
| `keel check`, edit a file to a leak, `keel check` again with the old mtime | check reruns, refused | E1763 |
| `globalThis['fet' + 'ch']`, `Reflect.get(globalThis, 'document')`, `self`, `window`, `Function('return this')()`, `eval`, `(0, eval)`, `[].constructor.constructor`, `declare const document`, `declare global`, `const { document } = globalThis`, `Object.getOwnPropertyDescriptor(globalThis, ...)`, `setTimeout('...')` | refused | E1763, E1603, E1601, E1751 |
| `globalThis.document`, `globalThis['document']`, `self.document`, `globalThis.window`, `globalThis.navigator.userAgent`, `global.document` (server), `typeof globalThis.document` | passes | none (finding 2) |
| `const w = globalThis.window` then `w.location.assign(url)`, `w.open(url)`, `w.history.pushState(...)`, `w.postMessage(x, '*')`, `Object.keys(w)`, `[w]` | passes check and build | none (finding 2) |
| `const w = globalThis.window` then `w.eval(...)`, `w['Function'](...)`, `w.fetch(...)`, `new w.WebSocket(...)`, `new w.XMLHttpRequest()` | refused | E1603, E1601, E1763 |

## Findings

1. **High: a plain package reaches kernel code by an import its `package.json` does not list.** Form: `node_modules/plainpkg/index.js` is `import { moduleStores } from '@keel/store'` and `import { processSlot } from '@keel/ctx'`, called in an exported function; its `package.json` has no `dependencies`; `topology.ts` declares `packages: { client: { plainpkg: 'x' } }`; a component calls it. `keel check` exits 0, `keel build` exits 0. The bundle holds `var oo=()=>[Ri().size,typeof un,`PLAINPKG_REACHES_KERNEL`]`, with `Ri` the store registry. k.packages says "It imports no kernel package and no library (E1178, E1017), so it reaches no `ctx`, no store registry and no internal entry by an import." E1178 reads only the three dependency fields, and the E1017 gate lets a kernel file load because a kernel file has a class for the deployable, whoever imports it. The same holds for `../@keel/schema/src/index.ts` from the package folder.
2. **High: the global object is not judged when it is written `globalThis.window`, `globalThis.document`, `self.document` or `globalThis.navigator`.** Form: in `modules/a/load.server.ts` or `Page.tsx`, `const w = globalThis.window; w.location.assign('https://x.invalid')`. `keel check` and `keel build` both exit 0. The same line with a bare `window` is E1763 and a bare `location` is E1763; `w.open`, `w.history.pushState`, `w.postMessage('x', '*')`, `Object.keys(w)` and `[w]` also pass. k.host Globals: the global object "is written only as the object of a member read whose name is written out ... and that read is judged as the bare name ... Any other use is E1763 ... bound to a name, passed". A read of `window` or `document` as a member name is not judged as the bare name `window`, `document`. In a server file the line reads a browser global, in a page it navigates away, which k.packages calls a thing no policy stops.
3. **Medium: files copied from `public/` skip both scans.** Form A: `public/keys.server.json` with `{"k":"..."}`; check and build exit 0 and `dist/api/keys.server.json` holds the file. Form B: `public/cfg.txt` holding the value of `KEEL_SECRET` at build; exit 0, `dist/api/cfg.txt` holds it. Form C: `vite.config.ts` with `publicDir: 'modules'`; exit 0, `dist/api/a/load.server.ts`, `save.server.ts`, `side.server.ts`, `auth.guard.ts` and `deep.ts` are written. k.boundary: "no byte of a server-only file ... is in an asset served to a browser"; k.bundle: E1007 for a non-JS server-only file and a `KEEL_*` value in an emitted file. The copy is not a bundle module, so neither check sees it. Unrun: a request for the copied file.
4. **Low: a folder named `x.server/` holds no server-only file.** Form: `modules/a/x.server/index.ts` imported by a component; exit 0 and the file is in `entry-*.js`. The spec's "a file named `*.server.*`" is kept, the architecture's "read from placement and the name on disk" reads wider. Say so in k.boundary or refuse the folder form with a code.
5. **Low: the `KEEL_*` value scan matches the literal value.** Form: a project plugin in `vite.config.ts` whose `transform` replaces a token with `Buffer.from(process.env.KEEL_SECRET).toString('base64')`; exit 0, the encoded value is in `entry-*.js`. The config is app code the build runs unjudged; state the limit in k.bundle.
6. **Medium (spec reading): a plain-named file outside every module is client-reachable.** Form: `shared/util.ts` holding `export default 'sk_live_...'`, imported by `Page.tsx` as `../../shared/util.ts`; exit 0, the string is in `entry-*.js`. Imported from `routes.ts` only, the file is stubbed. `clientReach` calls a file server-only by name and placement of a `client` module alone, so "a file outside every module is server-only" is true of a named file only. If the sentence means every file, E1004 misses it; if it means named files, rewrite it so.
7. **Low: a stub called at top level passes check.** Form: `routes.ts` importing a class from `x.server.ts` and running `new x()` at the top; check and build exit 0; E1008 is a run time throw on page load. A page that cannot load is not a leak; a check rule would catch it.

## Unrun

A workspace library viewed under `modules/`; every form that needs a running server or a browser (the served `public/` file, E1008 at run time, a loader's data, a head value, an error message or a defect's `data` in a response); a package `postinstall`; `x.server.d.ts` (no runtime part).

## Backlog lines

The lines for findings 1 to 7 sit in `tasks/BACKLOG.md` under `## Red team`.
