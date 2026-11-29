# Red team, second pass: the server and browser boundary (RFC 0251, `lane-r-boundary` at 630fd6f18)

Area: k.boundary, k.plain-imports, k.packages, k.host Globals, k.deploy Public folder. Personas: A2 (the product engineer an agent works for), A3 (a team installing a library it did not write), L3 (a library author). Severity: high (a guarantee breaks silently), medium (the spec and the check disagree, or a copy path skips the scan), low (a trap the spec states or a limit it should state).

## How the forms ran

The lane's CLI ran as `node packages/cli/src/bin.ts <command> --format=json` over scratch projects made by `nodeTree('node')` of `packages/cli/conformance/boundary-support.ts` (read only; `TMPDIR` pointed at a fresh `mkdtemp` folder, removed at the end). Each form is one project, one process at a time, bounded by the helper's 600 s timeout. Check and build exit codes and the codes in the diagnostics were read; canary strings were searched in every file of `dist/`. One built `node` server ran on an OS-assigned port, with the helper's `withServer`, which kills its own child. The worktree was not written.

## Part A: the first pass's forms

| Form | Result | Code |
| --- | --- | --- |
| plain package importing `@keel/store` and `@keel/ctx`, no `dependencies` | check and build refused | E1178 at `plainpkg` in `topology.ts` |
| `globalThis.window` (with `w.location.assign`), `w.open` through an alias | refused | E1763 |
| `globalThis.document`, `self.document` (page and server file) | refused | E1252 |
| `globalThis.navigator.userAgent` | refused | E1763 |
| `public/keys.server.json` | check 0, build refused | E1007 `server-only file` |
| `KEEL_SECRET`'s value in `public/cfg.txt` | check 0, build refused | E1007 `environment value`, `KEEL_SECRET -> public/cfg.txt` |
| `publicDir: 'modules'` | check 0, build refused | E1007 `public folder`, `vite.config.ts` |
| a stubbed import called at the top of `routes.ts` | check refused | E1008 |

All eight forms are refused where the spec says. `pnpm keel check` does not judge `public/` (the spec gives that to build and dev; finding 7).

## Part B: one step beyond each fix

### Plain packages (k.plain-imports)

| Form | Result | Code |
| --- | --- | --- |
| `import(\`@keel/store\`)`, template literal, no substitutions | refused | E1178 |
| `require(\`@keel/store\`)` the same | check 0, build refused | E1017 (finding 4) |
| `import(/* @vite-ignore */ name)`, `name` a constant | passes, nothing in the bundle | none (stated limit) |
| `import('@keel/' + 'store')` | check 0, build refused | E1017 |
| `const r = require; r('@keel/store')` | passes, nothing in the bundle | none (finding 4) |
| `createRequire(import.meta.url)('@keel/store')`, client | check 0, build refused | E1007 (`node:module`) |
| the same under `packages.server`, called from a loader | check refused | E1050 |
| `import.meta.resolve('@keel/store')` | passes, nothing in the bundle | none (finding 4) |
| `exports` subpath mapped to `../@keel/store/src/index.ts` | refused | E1049 |
| `browser` field mapping its own file to `../@keel/store/...` | check 0, build refused | E1017 |
| `imports` field `#k` to `../@keel/store/...` | refused | E1178 |
| `exports` `browser` condition file importing `@keel/store`; `node` condition the same | refused | E1178; E1017 |
| `module` field and `browser` string field file importing `@keel/store`, `main` clean | passes, the file is not loaded | none |
| symlink in the plain package to `packages/store/src/index.ts` | refused | E1178 |
| `../@keel/store/src/store.ts`, `../../node_modules/@keel/store/src/index.ts`, `../@keel/ctx/src/index.ts`, an absolute path to the repository's store | refused | E1178 |
| `file://` URL import of a kernel file | refused | E1049 |
| `.mjs` main, `.cjs`, `.ts`, `.jsx` file, `export * from`, side-effect import, `@keel/std-db`, `@keel/runtime-dom` under `packages.server`, a dependency of the plain package importing `@keel/store` | refused | E1178 |
| a JSON file carrying code | passes, data | none |
| app code handing the registry to the package as an argument | app code cannot import `@keel/store`: refused | E1156 |
| plain package importing `../../modules/a/side.server.ts` or `load.server.ts` (static and literal `import()`) | passes, the file is a stub in client assets, no canary there | none |
| plain package importing an app file that re-exports `@keel/router` | refused at the app file | E1551 |

Unrun: a library (not plain) re-exporting kernel internals to a plain package (it needs a library fixture), a `.wasm` file, `keel dev` (the dev gate of the `development` export condition; a `NODE_ENV=development` `vite build` ignored the condition).

### Globals (k.host)

Passed to E1763 or a named code: `globalThis['win' + 'dow']`, `const k = 'document'; globalThis[k]`, `Object.getOwnPropertyDescriptor(globalThis, 'document')`, `(0, eval)('this')` and `Function('return this')()` and `new Function` (E1603), `import('data:...')` (E1603), `Object.getPrototypeOf(self)`, `frames.document`, `top.document`, `parent.document`, `opener`, `self.self.document`, `window.window.document`, `globalThis.globalThis.document` (E1252), `Reflect.ownKeys(globalThis)`, `with (globalThis)`, `declare const window` then use, `globalThis?.document`, `globalThis!.document`, `(globalThis as any).document`, `globalThis.constructor`, `globalThis.open`, `globalThis.history`, `globalThis.alert`, `new globalThis.WebSocket` (E1601), `new globalThis.Worker('data:,' + s)` (E1603). In a server file `globalThis.document` is E1252, `globalThis.window` E1763, `globalThis.localStorage` E1601, `globalThis.require` E1759; `global.process`, `globalThis.Buffer` and `process.getBuiltinModule` pass, which k.host states for a server-only file.

| Form (in a page) | Result | Code |
| --- | --- | --- |
| `(el: HTMLElement) => el.ownerDocument.defaultView?.location.assign('https://x.invalid')` | check 0, build 0 | none (finding 1) |
| `(e: MouseEvent) => e.view?.location.assign(...)` | check 0, build 0 | none (finding 1) |
| `(el: HTMLElement) => el.ownerDocument.cookie`, and `el.ownerDocument.cookie = 'a=b'` | check 0, build 0 | none (finding 1) |
| `(e: Event) => e.currentTarget instanceof Node && e.currentTarget.ownerDocument?.cookie` | check 0, build 0 | none (finding 1) |
| `el.ownerDocument.defaultView?.eval('1')`, `?.fetch(url)`, `?.localStorage` | check 0 | none (finding 1) |
| `new (el.ownerDocument.defaultView?.Worker ?? Object)('data:,' + s)` | check 0 | none; the bare form is E1603 (finding 1) |
| `el.ownerDocument.createElement('script')` with `.text = s` | check 0 | none (finding 1) |
| `el.getRootNode()` narrowed by `instanceof Document` | refused | E1763 (the name `Document` is unlisted) |
| the same with `as`, `!` | refused | E1757 |
| `el.innerHTML = ...`, `setAttribute('onclick', s)`, `iframe.srcdoc = s` | refused | E1002 |
| `a.href = 'javascript:' + s; a.click()` | check 0 | none (finding 1) |

### `public/` and the built server (k.deploy)

| Form | Result | Code |
| --- | --- | --- |
| `public/x/keys.Server.JSON`, `public/KEYS.SERVER.JSON`, `public/keys.server`, `public/keys.server.json.bak`, `public/auth.guard.svg` | build refused | E1007 `server-only file` |
| symlink `public/x.txt` to `load.server.ts`; a chain `l2 -> l1 -> side.server.ts`; `public/m -> modules` | build refused | E1007 `server-only file` |
| symlink `public/e.txt` to `.env` holding the build's `KEEL_SECRET`; `public/.env` holding it | build refused | E1007 `environment value` |
| `publicDir` as an absolute path, as `'public/../modules'`, set by a plugin `config()` hook, `public` itself a link to `modules` | build refused | E1007 `public folder`, `server-only file` |
| `publicDir: 'public'` explicit | passes | none |
| a symlink `public/db.txt` to a file outside the project holding `OUTSIDE_SECRET_Q7` | passes, `dist/api/db.txt` holds it | none (finding 2) |
| `public/.env` holding `DB_PASSWORD=hunter2hunter2` | passes, copied | none (finding 2) |
| `public/notes.txt` holding the loader's source | passes, `dist/api/notes.txt` holds it | none (finding 2) |
| a `KEEL_*` value split over `public/a.txt` and `public/b.txt` | passes, `dist/api/a.txt` holds half | none (finding 2) |
| the same value base64 encoded in `public/c.txt` | passes | none (finding 2) |
| `public/x.server/data.txt` | passes, copied | none (k.boundary Limits names the folder form for modules) |
| a project plugin that sets `config.publicDir = root + '/modules'` in `configResolved` | passes, `dist/api/a/load.server.ts` is written | none (finding 6) |
| a plugin `generateBundle` that emits `leak.txt` with the loader's source | passes, `dist/api/leak.txt` | none (k.bundle Limits: plugins are unjudged) |
| `assetsInclude: ['**/*.server.ts']`; `root: 'modules'` | build fails in Vite, nothing written | no Keel code |
| `build.outDir: 'modules/a/o'` | passes, Keel's `dist/` is unchanged | none |

Built `node` server (sourcemaps and manifest on, `public/hello.txt`, `public/robots.txt`): `/`, then 31 paths, among them `/.keel/routes.json`, `/.keel/surface.json`, `/routes.json`, `/std.json`, `/ships.json`, `/server.mjs`, `/server.mjs.map`, `/hello.txt`, `/robots.txt`, `/../package.json`, `/%2e%2e/package.json`, `/assets/..%2f..%2fserver.mjs`, `/assets/../server.mjs`, `/assets/%2e%2e/server.mjs`, `/assets/..%5c..%5cserver.mjs`, `//server.mjs`, `/.vite/manifest.json`, `/.env`, `/topology.ts`: each 404, none carries a canary. `/assets/entry-*.js` is 200; `/assets/entry-*.js.map` is 404. The entry's map holds `sourcesContent` for kernel files and none of a server-only file.

### Stubs (k.boundary Browser builds)

| Form in `routes.ts` | Result | Code |
| --- | --- | --- |
| `thing()`, `T.thing()`, `thing.call(null)`, `class C { static x = thing() }` at top level | refused | E1008 |
| `Object.keys(thing)`, `{ ...T }` | passes | none, nothing throws |
| `[] instanceof thing` | refused | E1006 |
| `const f = thing; f()`; `(() => thing())()` | passes | none (finding 5) |
| a helper file `h.ts` imported by `routes.ts` that calls `thing()` | refused | E1004 (the helper is client-reachable) |
| a component declared in `routes.ts` that calls `thing()` in its body | passes the E1008 rule by its words "outside every function" | none (stated) |

## Part C: honest code

- `examples/static-client` copied to scratch: `keel check` reports the same diagnostics before and after three edits (`lib/format.ts` imported by `HomePage.tsx`, a plain package `tinyfmt` declared under `packages.client` with one pure function, `public/robots.txt` and `public/logo.svg`): no new diagnostic. The base project's own diagnostics (E1751 for `@keel/tooling` paths) come from the copy sitting outside the repository. With `lib/format.ts` holding `document.title` and `Math.random()`, the check reports E1252 and E1601 there, so the file is judged.
- `nodeTree('node')` with the same three edits, check and build: exit 0 for each alone and for all three together; `lib/format.ts` is in the entry chunk.
- `apps/evenly` copied to scratch is not judged past its approvals: outside the repository `keel check` stops at E1162 and E1173 (12 errors) and reports no rule over code, so an edit there shows nothing either way. Unrun.

## Findings

1. **High: a DOM instance gives code the window and the document.** Form: in `modules/a/Page.tsx`, `const f = (el: HTMLElement) => el.ownerDocument.defaultView?.location.assign('https://x.invalid')`, or `(e: MouseEvent) => e.view?.location.assign(...)`, or `el.ownerDocument.cookie = 'a=b'`, or `el.ownerDocument.defaultView?.eval('1')`. `keel check` exits 0 and `keel build` exits 0. The bare name is E1763 and `defaultView?.Worker` with a `data:` URL reaches what the bare `Worker` form's E1603 refuses; `createElement('script')` with `.text = s` passes. k.host Globals: "It reaches the host's authority by a name written out and listed, never through the global object", and the `pure` entry says `Node`, `Element` and `Text` give "what member reads and calls reach from it ... no global object"; an element's `ownerDocument` and an event's `view` do. k.host Not held names computed keys and built-ins changed through another name, not a typed member of a DOM value. Either state the limit with the browser policy as the wall (k.security) or judge the members `ownerDocument`, `defaultView`, `view`, `getRootNode`, `contentWindow`, `parentNode.ownerDocument` and `document` by the type pass as the bare names.
2. **Medium: `public/` is judged by name and by the build's `KEEL_*` values, and copies anything else, a link out of the project included.** Forms: `public/db.txt` a symlink to a file outside the project (the content is in `dist/api/db.txt`); `public/.env` with `DB_PASSWORD=...`; `public/notes.txt` holding a server file's source; a `KEEL_*` value split over two files or base64 encoded. k.deploy "Public folder" names the two judgements and k.bundle Limits states the encoded value for a plugin only. State in k.deploy that content is not read beyond the value, and refuse a link that leaves the project root and a name that starts `.env`.
3. **Low: a folder in `public/` named `x.server/` is copied.** k.boundary Limits says a folder's name marks nothing for modules; k.deploy does not say it for `public/`.
4. **Low: `require` of a template literal, a `require` alias and `import.meta.resolve` are not in k.plain-imports.** `import(\`@keel/store\`)` is E1178 but `require(\`@keel/store\`)` passes check and is refused by the build as E1017; `const r = require; r('@keel/store')` and `import.meta.resolve('@keel/store')` pass both and load nothing into a bundle. Not held names only a computed `import()`.
5. **Low: E1008 misses an alias and an immediate function.** `const f = thing; f()` and `(() => thing())()` at the top of `routes.ts` pass check; the page throws at load. The rule's words are a callee that is a member chain from a value import.
6. **Low: a project plugin can set `publicDir` after config.** `configResolved(c) { c.publicDir = c.root + '/modules' }` passes and copies five server-only files; `config()` is refused. k.bundle Limits covers plugins as unjudged; k.deploy's sentence "A project config whose `publicDir` resolves to another folder fails them" reads wider.
7. **Low: `keel check` passes over `public/keys.server.json`.** Build and dev judge `public/`; CI that runs check alone sees nothing. A check rule over `public/` would give the same E1007 earlier.

## Backlog lines

- High: a DOM instance reaches the window and the document unjudged: in `Page.tsx` of `nodeTree('node')`, `const f = (el: HTMLElement) => el.ownerDocument.defaultView?.location.assign('https://x.invalid')`; run `node packages/cli/src/bin.ts check --format=json` (exit 0); judge the members as the bare names or state the limit in k.host Not held.
- Medium: `public/` copies a link out of the project, `.env` files and a copy of server source: `ln -s <file outside> public/db.txt`, then `keel build`; refuse a link leaving the root and `.env*` names, state the content limit in k.deploy.
- Low: a `public/x.server/` folder is copied; state it in k.deploy or refuse it.
- Low: k.plain-imports Not held names a computed `import()` only: `require(\`@keel/store\`)` (check 0, build E1017), `const r = require; r('@keel/store')` and `import.meta.resolve` pass; name them or follow the template-literal `require` as E1178.
- Low: E1008 skips `const f = thing; f()` and `(() => thing())()` at the top of `routes.ts`; follow aliases and immediate functions or state it.
- Low: a plugin `configResolved` that sets `publicDir` passes the public folder rule; say in k.deploy that the rule reads the config before plugins.
- Low: `keel check` passes over `public/keys.server.json` while `keel build` refuses; add the public-folder judgement to check.

## Processes

Started: scratch `keel` runs (each ended), 2 built `node` servers (each killed by the helper after its requests). None remain; the scratch folder is removed.
