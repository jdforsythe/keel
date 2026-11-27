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
`Boundary` (from `@keel/runtime-dom`) catches throws from render, `computed`, `effect`, and event handlers (including rejections of promises they return, and a failed `Result` they return, k.failures) in its subtree. The nearest boundary wins. On catch the subtree's scope is disposed and `fallback` renders with a `CaughtError`: `KeelError<'keel.unexpected'>` for any throw, or `schema.invalid` (`data.issues` too) for a host element's value or `emit` detail that fails its schema (k.host-element, k.host-code); `data.at` of either is the element id where the throw surfaced; `reset()` re-renders the children in a fresh scope. Every route is a boundary whose fallback is its `errorElement`; the app root has a default one, for a `mount` tree and for each island `resume` resumes: it catches what any Boundary catches, reports the error to the ctx (k.ctx `error`) and renders `<pre data-k-error="<at>">` holding `keel.unexpected` (`mode: 'dev'`: the message) in place of that tree or island (a throw while `resume` claims an island is a mismatch, k.runtime E1253). A throw at no element of its own (the root component's own `effect`, `computed` or render) has `data.at` the `data-k` at the root's place (the `mount` element, the island's parent), else `""`. A handler's throw has `data.at` an id the compiler wrote: the id `on` registered it under, else the `data-k` of its element or of the nearest ancestor with a non-empty one (the compiler stamps a bound template element's id, and a bound k.ui base element's literal `id`), else `""`; an `id` set at runtime never is, and the `attr` op never sets `data-k`. A `resource` fetcher failure is its `error` state, not a throw (k.reactive). A handler's promise that rejects after its Boundary is disposed is reported to the ctx as the root Boundary reports (k.ctx Reports), with no fallback.

**Handlers.** A callback whose promise the kernel owns is a `Handler<A = []>` (`@keel/runtime-dom`), `((...args: A) => void) | ((...args: A) => Promise<void>)`, so `() => seen.push(x)` and an `async` body both fit: a k.ui element's, `on`'s, a `Part`'s (k.aria, k.roles) and a `Host`'s `onEvent`; its Boundary takes a rejection or a failed `Result`. A component library types a callback prop its code calls from a kernel handler as a `Handler` and returns the call's result (k.aria `onKey`); a `=> void` prop is E1456 at the app's `async` argument, and a library statement dropping a `Handler`'s result is E1456 in the library. A `Handler`'s `Result` is not dropped: when a handler (a k.ui element's, `on`'s, a `Part`'s, a `Host`'s `onEvent`) returns an `err` or a promise resolving to one, the kernel reports it to the nearest Boundary as a throw would, as `keel.unexpected` with the error's `code` as its message and `data.at` the handler's (k.errors Boundaries). An author who writes `onClick: () => attempt(save)` sees the failure, and an agent making check pass cannot hide one there.

**Floating promises.** A failure is either handled by code that reads it or reaches an owner that reports it; check's E1456 and E1453 forms, a `Handler`'s returned `Result` and the run-time owners are k.failures.
1. a promise or promise array that is an expression statement's value, through parentheses, `void`, each comma operand and each branch of `?:`, `&&`, `||` and `??`, in a statement E1453 does not report, and inside an `await` operand each comma operand but the last and each `void` operand: `promise not awaited, returned or passed on`;
2. a `const`, `let` or `var` binding, not exported, whose initializer is a promise or promise array and whose name nothing in its scope reads (a write is no read; each destructured name alone), at the name, that message;
3. a function returning a promise, an object literal's method among them, given as a call's argument, a JSX attribute's value or an object literal's property or method where the type it meets is a function type, or a union whose members with a call signature are function types (`EventListenerOrEventListenerObject`), with no return type holding a promise or being `any` or a type parameter, nor `unknown` but in a type declared in a file E1456 reads (a project's `drop(f: () => unknown)`): `async function given where its promise is dropped`.
A promise awaited (`await`, `for await`), returned, given as a call's argument, or stored in a property, an element or a binding something reads does not float. A rejection handler, `.catch(g)` or `.then(f, g)` with `g` of a function type, is a catch: the statement does not float, and E1452 judges the catch in app code; `.then(f)`, `.then(f, undefined)`, `.then(f, null)` and `.finally(f)` pass the rejection on and are judged as their receiver. A callback whose promise the kernel owns is a `Handler<A = []>` (`@keel/runtime-dom`), `((...args: A) => void) | ((...args: A) => Promise<void>)`, so `() => seen.push(x)` and an `async` body both fit: a k.ui element's, `on`'s, a `Part`'s (k.aria, k.roles) and a `Host`'s `onEvent`; its Boundary takes a rejection. A component library types a callback prop its code calls from a kernel handler as a `Handler` and returns the call's result (k.aria `onKey`); a `=> void` prop is E1456 at the app's `async` argument, and a library statement dropping a `Handler`'s result is E1456 in the library. E1456 reads app code, `unsafe/` lifted ranges and a library's files (k.library In an app); not with `check(files, { types: false })`. Fix, for a statement directly in an `async` body, only where it awaits the promise itself: `await ` before the expression, in place of a leading `void `, parenthesised when it binds looser (`x && save()`), and `await Promise.all(…)` around a promise array; none for a comma operand, a binding or a callback.

**Rules.** E1451 `throw` in app code (fix: `return err(...)`) · E1452 `try`/`catch` or `.catch()` in app code, message `catch in app code: let it reach the Boundary, or attempt(fn) and narrow r.ok` · E1453 a `Result` or `Promise<Result>` discarded as an expression statement, bound to a name nothing reads (message `Result discarded: narrow on r.ok and handle r.error`) or returned where it is dropped (message `Result returned where it is dropped`, k.failures) · E1454 two `s.error` declarations with the same code · E1456 a floating promise (k.failures).

**Conformance.**
- `ok(v)` is `{ ok: true, value: v }`; `err(e)` is `{ ok: false, error: e }`.
- `s.result(T, E)` round-trips every generated ok and err value through its JSON codec.
- `attempt` returns `ok(value)` when `fn` returns, and `err` with code `keel.unexpected` when `fn` throws or its promise rejects; it never throws.
- A throw during a child's render renders the nearest enclosing Boundary's fallback; content outside that boundary is unchanged and no outer fallback renders.
- After a catch, no effect created in the failed subtree runs again.
- `reset()` re-renders the children; if they throw again the fallback renders again with the new error.
- A throwing transaction leaves `snapshot()` and `log()` equal to their values before the call.
- Each of E1451-E1454 has a fixture that triggers it and a clean counterpart.
- After `resume`, an island whose handler throws reports one `keel.unexpected` with that element's id as `data.at` to an observer and renders the root fallback, holding only `keel.unexpected`, in place of the island; the page's other islands keep handling events; under `mount` the same throw reports the same error.
- After `resume`, an `effect` created in an island's component that throws on a later `signal.set` reports one `keel.unexpected` with `data.at` `""` (no stamped parent) and renders the root fallback in place of the island, also for an island re-rendered on the client after a mismatch; the other islands keep handling events.
- A handler registered with `on(element, …)` on an element whose `id` is set at runtime throws with `data.at` the `data-k` of its nearest ancestor that has one, else `""`; `attr(el, "data-k", …)` sets nothing.
- In a compiled module, a throwing `onClick` on a k.ui base element with a literal `id` (a `.tsx` tag or a `.ts` call `Button({ id: "…" })`) reports that id as `data.at`; with `id={expr}` and no stamped ancestor it reports `""`; on a plain element it reports the element's compiler id.
- With `mode: 'dev'`, the root fallback `resume` renders in place of an island whose handler throws holds the error's message; without `mode` it holds only `keel.unexpected`.
- The same component and the same click report the same `data.at` under `mount` and after `resume`, for a handler's throw, for a binding's throw (the element the binding writes) and for the component's own `effect` throw (`""`), when the handler's write makes the computed they read throw.
