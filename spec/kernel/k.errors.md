# k.errors: Results and boundaries
status: implemented

**Split.** Expected failures (invalid input, not found, denied, conflict, network) are values: `Result`. Unexpected failures (bugs, broken invariants, throwing libraries) are exceptions caught by the nearest `<Boundary>`.

**API.**
```ts
import { s, ok, err, attempt, type Result } from '@keel/schema'
export const OrderLocked = s.error('orders.locked', s.object({ id: s.id('Order') })) // in *.schema.ts
function close(o: Order): Result<Order, s.infer<typeof OrderLocked>> {
  return o.locked ? err(OrderLocked.make({ id: o.id })) : ok({ ...o, open: false })
}
const r = close(order)
if (r.ok) use(r.value); else show(r.error.code)
const parsed = await attempt(() => lib.parse(text))
```
- `Result<T, E>`'s only constructors are `ok` and `err`; no `map` or `unwrap`: narrow on `r.ok`. `s.result(T, E)` is its schema (codec for loaders, actions, services).
- `KeelError<C, D>` is a serializable `{ code: C, message: string, data: D }`. `code` is a dotted string literal; app codes start with the module id (E1155). `s.error(code, data)` declares one; `.make(data, message?)` builds one (message defaults to the code).
- Kernel codes: `keel.unexpected`, `keel.notFound`, `keel.denied`, `keel.fields` (k.forms), `keel.payloadTooLarge`, `keel.conflict`, `keel.unreachable` and `keel.busy` (k.server), `schema.invalid` (`SchemaError`, data `{ issues: { path, rule }[] }`), `api.*` (k.services). KeelError codes are data, E-codes diagnostics; they never share a namespace.
- `attempt(fn)` is the only sanctioned catch: it runs `fn` (sync or async) and returns `err` with `keel.unexpected` if it throws or rejects. It never throws.

**Boundaries.**
```tsx
<Boundary fallback={(e, reset) => <Retry error={e} onRetry={reset} />}>
  <OrderPanel id={id} />
</Boundary>
```
`Boundary` (from `@keel/runtime-dom`) catches throws from render, `computed`, `effect`, and event handlers (including rejections of promises they return) in its subtree. The nearest boundary wins. On catch the subtree's scope is disposed and `fallback` renders with a `CaughtError`: `KeelError<'keel.unexpected'>` for any throw, or `schema.invalid` (`data.issues` too) for a host element's value or `emit` detail that fails its schema (k.host-element, k.host-code); `data.at` of either is the element id where the throw surfaced; `reset()` re-renders the children in a fresh scope. Every route is a boundary whose fallback is its `errorElement`; the app root has a default one, for a `mount` tree and for each island `resume` resumes: it catches what any Boundary catches, reports the error to the ctx (k.ctx `error`) and renders `<pre data-k-error="<at>">` holding `keel.unexpected` (`mode: 'dev'`: the message) in place of that tree or island (a throw while `resume` claims an island is a mismatch, k.runtime E1253). A throw at no element of its own (the root component's own `effect`, `computed` or render) has `data.at` the `data-k` at the root's place (the `mount` element, the island's parent), else `""`. A handler's throw has `data.at` an id the compiler wrote: the id `on` registered it under, else the `data-k` of its element or of the nearest ancestor with a non-empty one (the compiler stamps a bound template element's id, and a bound k.ui base element's literal `id`), else `""`; an `id` set at runtime never is, and the `attr` op never sets `data-k`. A `resource` fetcher failure is its `error` state, not a throw (k.reactive).

**Floating promises.** Through the check's type pass (as E1453), a promise is an expression whose type is, or is a union holding, a type with a callable `then` member; `any` and `unknown` are not. A promise floats, E1456 at its first character, when it is:
1. the value of an expression statement, through parentheses, `void`, each operand of the comma operator and each branch of `?:`, `&&`, `||` and `??`, in a statement E1453 does not report: `promise not awaited, returned or passed on`;
2. an expression whose type is a function returning a promise, written as a call's argument, a JSX attribute's value or an object literal's property where the type it meets is a function type, or a union of function types, no return type of which holds a promise or is `any`, `unknown` or a type parameter (`forEach`, a listener typed to return `void`): `async function given where its promise is dropped`.
A promise awaited (`await`, `for await`), returned, given as a call's argument or stored in a binding, property or element does not float; nor does a statement whose promise is chained by `.then(f, g)` with two arguments or `.catch(g)`, while `.then(f)` and `.finally(f)` pass the rejection on and are judged as their receiver. A callback whose promise the kernel owns is typed `Handler<A>` (`@keel/runtime-dom`), `((...args: A) => void) | ((...args: A) => Promise<void>)`, `A` defaulting to `[]`, so an expression body of any type (`() => seen.push(x)`) and an `async` one both fit: each k.ui element's and `on`'s event handler, a `Part`'s handlers (k.aria, k.roles) and a `Host`'s `onEvent`; its Boundary takes a rejection. A loader's or action's `fn`, a guard and a runner's `run` return their promise to the server. A component library's callback prop that its code calls from a kernel handler is a `Handler`, and that code returns the call's result to the kernel handler (k.aria `onKey`); a `=> void` prop is E1456 at the app's `async` argument, and a library statement dropping a `Handler`'s result is E1456 in the library. E1456 reads app code, an `unsafe/` file's lifted ranges and a library's files among it (k.library In an app); with the type pass off (`check(files, { types: false })`) it is not reported. Fix: for a statement directly in an `async` function's body, `await ` before the expression, in place of a leading `void `, the expression in parentheses when it binds looser than `await` (`x && save()`); none otherwise. Work that outlives its caller is a job (`enqueue`, std.jobs) or a runner (k.topology Runners) on the server; in the browser, a `task` of a scope (k.reactive Tasks), a `resource` for a value, and a handler's returned promise. Keel has no fire-and-forget.

**Rules.** E1451 `throw` in app code (fix: `return err(...)`) · E1452 `try`/`catch` or `.catch()` in app code (fix: `attempt`) · E1453 a `Result` or `Promise<Result>` discarded as an expression statement · E1454 two `s.error` declarations with the same code · E1456 a floating promise (fix: `await`).

**Conformance.**
- `ok(v)` is `{ ok: true, value: v }`; `err(e)` is `{ ok: false, error: e }`.
- `s.result(T, E)` round-trips every generated ok and err value through its JSON codec.
- `attempt` returns `ok(value)` when `fn` returns, and `err` with code `keel.unexpected` when `fn` throws or its promise rejects; it never throws.
- A throw during a child's render renders the nearest enclosing Boundary's fallback; content outside that boundary is unchanged and no outer fallback renders.
- After a catch, no effect created in the failed subtree runs again.
- `reset()` re-renders the children; if they throw again the fallback renders again with the new error.
- A throwing transaction leaves `snapshot()` and `log()` equal to their values before the call.
- Each of E1451-E1454 has a fixture that triggers it and a clean counterpart.
- In `modules/m/a.server.ts`, with `save` typed `() => Promise<void>` and `load` `() => Promise<Result<number, KeelError>>`, inside `async function f()`: `save()`, `(save())`, `void save()`, `x && save()` (`x` a `boolean` parameter) and `void load()` are one E1456 each, message `promise not awaited, returned or passed on`, whose fix makes the statement `await save()` (`await load()` for the last); `load()` is one E1453 and no E1456; `await save()`, `return save()`, `const p = save()`, `use(save())` and `save().then(g, h)` are none; `save().then(g)` is one E1456 at `save`.
- In `function g()` (not `async`) of that file, `save()` is one E1456 with no fix; in `modules/m/a.test.ts` it is none.
- `[1].forEach(async () => {})`, and `run(async () => {})` with `run` typed `(f: () => void) => void`, are one E1456 each at `async`, message `async function given where its promise is dropped`, no fix; `await Promise.all([1].map(async () => {}))`, `run(async () => {})` with `run` typed `(f: () => void | Promise<void>) => void`, `<Button onClick={async () => {}}>` (k.ui) and `on(el, 'click', async () => {})` are none.
- A function returning a `PromiseLike<void>` or an object with a callable `then`, used as a statement, is one E1456; a value typed `any`, and every promise with `check(files, { types: false })`, is none.
- `const h: Handler = () => seen.push(1)` and `const a: Handler<[number]> = async (n) => { await use(n) }` compile; a library prop `onSelect: (key: string) => void` given `async (k) => { await use(k) }` in `modules/m/Page.tsx` is one E1456 at `async` there, and given the same argument as a `Handler<[string]>` prop, none; in that library, `onClick: () => { props.onSelect(k) }` with `onSelect` a `Handler<[string]>` is one E1456 at `props`, and `onClick: () => props.onSelect(k)` none.
- `save()` as a statement in `node_modules/@acme/charts/src/chart.ts` of an installed library (k.library) is one E1456 there, with no fix; inside the function given to `unsafe('r', () => { save() })` in `modules/m/unsafe/a.ts`, one E1456, and `save().catch(h)` there none.
- After `resume`, an island whose handler throws reports one `keel.unexpected` with that element's id as `data.at` to an observer and renders the root fallback, holding only `keel.unexpected`, in place of the island; the page's other islands keep handling events; under `mount` the same throw reports the same error.
- After `resume`, an `effect` created in an island's component that throws on a later `signal.set` reports one `keel.unexpected` with `data.at` `""` (no stamped parent) and renders the root fallback in place of the island, also for an island re-rendered on the client after a mismatch; the other islands keep handling events.
- A handler registered with `on(element, …)` on an element whose `id` is set at runtime throws with `data.at` the `data-k` of its nearest ancestor that has one, else `""`; `attr(el, "data-k", …)` sets nothing.
- In a compiled module, a throwing `onClick` on a k.ui base element with a literal `id` (a `.tsx` tag or a `.ts` call `Button({ id: "…" })`) reports that id as `data.at`; with `id={expr}` and no stamped ancestor it reports `""`; on a plain element it reports the element's compiler id.
- With `mode: 'dev'`, the root fallback `resume` renders in place of an island whose handler throws holds the error's message; without `mode` it holds only `keel.unexpected`.
- The same component and the same click report the same `data.at` under `mount` and after `resume`, for a handler's throw, for a binding's throw (the element the binding writes) and for the component's own `effect` throw (`""`), when the handler's write makes the computed they read throw.
