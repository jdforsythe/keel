# k.runtime: DOM runtime and islands
status: implemented

**API.** App code uses only `mount` and the intrinsics `If`, `For`, `Match`, `Case`, `Boundary` from `@keel/runtime-dom`.
`mount(Component, el, { ctx, onError?, mode? })` (generated entry only; the root takes no props) renders a client-only tree into `el`, passing `ctx` as the root component's second argument, and returns `dispose`. `onError` also gets each error the default root Boundary renders. Server-rendered apps' entries call `resume` (`@keel/runtime-dom/ops`), which passes `ctx` to every island root. Both take `mode` (k.fallbacks): `'dev'` only under `keel dev`, else `'production'` (k.deploy).

**Ops.** Compiler-only (k.compiler): `template(html)`, `clone(t)`, `text(node, fn)`, `attr(el, name, fn)`, `prop(el, name, fn)`, `on(target, type, handler)` (`target`: element id or `Element`), `cond`, `list`, `match`, `boundary`, `slot`; `element(tag, fill)` (also k.ui). Each binding is an `effect` in the owning component's scope that writes exactly one DOM location; disposing the scope removes it. `attr` with `null` or `false` removes the attribute; `true` sets it empty. `attr` and `prop` apply the URL policy (k.compiler); `attr` binds nothing for an `on*` name, a `<base>` `href` or a `<meta>` `http-equiv`.

**Events.** Delegated: one listener per event type at the mount or island root. Handlers are in a table keyed by element id (k.component). Dispatch walks from the target to the root, calling each handler on the path innermost first, until `stopPropagation`. Non-bubbling events (`focus`, `blur`, `mouseenter`, `mouseleave`, `scroll`, `load`, `error`, `cancel`, `close`) bind on the element.

**Page work.** A component starts page work when its body calls `effect` or `task` (k.task), or renders an element with a handler or a binding that reads client-writable state. A route level in which any component starts page work is an island, whatever element that component returns: a k.ui element, another component, an op. Two things make it one, and either is enough. The compiler binds what it sees by name within a file, with `data-k`: an element with an `on` binding or a binding whose expression reads a `signal`, `computed` or `resource` declared in the file or calls `.get`/`.select`, and the root template element of a component that calls `effect` or `task`. And while a server renders a level, each `effect` and `task` call records that the level has page work, so no position in the source is one the mark misses. A level with page work whose render returns no element to carry `data-k-island` fails as a throw with E1259, `<component> starts page work but its route level renders no element`, also at check where the level's component returns none. Everything else is static HTML and ships no JS. An island ships the runtime and its level's components, as one with a handler does; `keel build`'s summary counts, as `pageWork`, the component files that call `effect` or `task`.

**Islands and resume.** The server emits:
- `data-k="<elementId>"` on every bound element, from its template;
- `data-k-island="<componentId>"` on each island root (a k.server route level whose returned element has a `data-k` element outside nested islands, or whose render started page work, keyed by route id);
- `<script type="module" src="/@keel/entry.ts">` only when the page has an island: the generated resume entry. It imports `components` (by route id; best effort) from `/@keel/islands.ts` and calls `resume(document.body, components, { ctx, stores, mode })` with a real `ctx`;
- one `<script type="application/json" id="k-state">` with the fallback `title` (the deployable's name, k.head), store snapshots, island props, the served `route` (`{ id, path, href, params, search }`), encoded by their schema codecs, and a failed loader's `error` (`code`, `data.at` only).

Resume restores stores, finds bound nodes by `data-k`, attaches bindings and delegated handlers, and neither re-renders nor re-runs loaders. All islands resume at load. `resume` first reports `route` as a `nav`, then that `error`; per island it then fires `input` on each control off its default value with none queued, then replays queued events in order, reporting each before its handlers.

**Resume markup.** The server wraps each structural op's content (`If`, `For`, `Match`, `Boundary`) in `<!--[-->` … `<!--]-->`, right before the op's anchor; regions nest. At resume the island's first template claims its root element, and each op claims the elements of its region in order (rows of a `For` in list order); a template slot `<!--+-->` holds one element, which its component claims; `element` claims the next element, and its `fill` claims the children; claimed nodes are kept, and later content is inserted before the closing marker. Tags and structure must match the compiled templates; text and comments are not compared. A missing marker, a missing or extra element, or a slot without its element is a mismatch (E1253): that island re-renders on the client in place of the server element, dropping its queued events.

**Rejections.** `mount` and `resume` listen for the window's `unhandledrejection` until disposed, one listener per ctx. Each rejection no code handled (k.failures Run time) is reported to that ctx's observers as an `error` event, `keel.unexpected` with `String(reason)` as its message and `data.at` `""`. No scope owns it, so no Boundary renders. The listener never calls `preventDefault` and the event is not sent to `reportError` (k.ctx Reports): the browser's own report stands, once, for the console and the page's monitoring.

**Rules.** E1251 app code imports a runtime op · E1252 `document` or `window` in app code outside the generated entry · E1253 server HTML does not match the compiled structure at resume (dev diagnostic) · E1259 page work in a route level that renders no element.

**Conformance.**
- `mount` then `dispose` leaves no event listener or reactive subscription.
- A tree using N bubbling event types has exactly N bubble listeners on its root.
- After resume, every server-rendered node keeps its identity, `state()` equals the serialized snapshot, and firing an event by id yields the same state and DOM as a client-only render.
- A page with no islands loads no runtime JS: its document has no `<script type="module">`, `data-k`, or `data-k-island`; a page with an event handler has all three, and `resume` attaches the handler to server nodes.
- An event fired before its island resumes is applied exactly once after resume.
- A `createApp` document with an island loads a module script whose URL answers 200 JavaScript that calls `resume`.
- A handler on an inner element runs before one on its ancestor; `stopPropagation` in the inner handler prevents the outer one.
- `mount` `onError` receives the error the root boundary rendered; its fallback shows the message only with `mode: 'dev'`.
- `attr(el, 'x', fn)` removes `x` when `fn` returns `false` and restores it on a string.
- JSX spread `{...{ onclick: 'alert(1)' }}` creates no `onclick` attribute.
- An island rooted at a k.ui base element, or with a child component in a template, resumes without E1253, keeping every server element and the focus.
- An observer on the resume ctx gets the served `nav`, an `input` for a field typed before load, then each queued event, once.
- After resume of a page whose loader failed, an observer gets the served `nav`, then its `error` with only `code` and `data.at`.
- A `node` app's page whose only component with page work is a leaf `Clock` that calls `task(ctx, work)` and returns `<Text>` is served with `data-k-island`, a `<script type="module">` and no E1253, and after `resume` `work` has run once; the same leaf calling `effect`, and one whose root is another component, likewise.
- A route level whose component calls `task(ctx, work)` and returns `null` answers as a throw whose message starts with `E1259` and names the component, and `keel check` reports one E1259 at the component's name.
- `keel build` of an app with two component files calling `task` and one calling `effect` has `counts.pageWork` 3 in its summary; with none, 0.
- After `resume` in a browser, `drop(save())` in a click handler, with `save` rejecting `Error('x')` and `function drop(_x: unknown): void {}`, gives an `['error']` observer on the ctx one `keel.unexpected` event with message `Error: x` and `data.at` `""`, calls `reportError` zero times and leaves the `unhandledrejection` event's `defaultPrevented` false; after `dispose`, a second such rejection reaches no observer.
