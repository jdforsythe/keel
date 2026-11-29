# k.given: Promises and Results given on
status: proposed

Where a promise or a `Result` is handed to other code, the type it meets decides, under k.stored's terms (direct, keeps, place, read). A carrier goes only where the type keeps it, and where check reads the code that took it, that code is held to read it.

**Meeting a type.** A value that keeps a carrier is given on where it is an argument, a spread argument, a JSX attribute's value, an assigned value or a returned value, and the parameter's, prop's or target's type, or the function's written return type, keeps it. Where a parameter's type keeps it only through a type parameter of the function called (`hand<T>(x: T)`, `Promise.all`, `Array.from`, `new Box(p)`), the argument is carried on only when the call's result keeps a carrier. The result then stands for the argument: it is judged where it stands, and a name it initializes is a place (k.stored Places).

**Lost.** A value that keeps a carrier and is no use of a place (a call, a `new`, a literal holding one), where the type it meets keeps none, is reported at the value: `unknown`, `any`, `object`, a type parameter the result does not carry, `Promise<unknown>` for a promise of a `Result`. A promise is E1456, `promise given where its type is lost: await it, or type the parameter as a promise`; a `Result`, or a promise of one, is E1453, `Result given where its type is lost: read its error, or type the parameter as a Result`. In any other position that reads nothing (the receiver of a store, `signal<Promise<void> | null>(null).set(save())`; a size, `[save()].length`; a template), such a value is reported there with a statement's message (k.floating 1, E1453's discarded form). A use of a place in such a position is not reported there: it reads nothing (k.stored Reads). No fix is offered.

**Parameters.** In a function written in a file E1456 reads, with a body:
- a parameter whose written type is direct is a place;
- a parameter whose written type is an object type declared in a file E1456 reads (an interface, an alias, a class, a type written in place; a component's props among them) is a place for each property, at any depth through such object types, whose type is a promise, a `Result` or a union with one. It is read by a use that reaches that property (`b.r`, a destructured `{ r }`) standing in a reading position, or by the parameter itself, or a part of it that still holds the property, standing in position 3, 4 or 5.
A parameter with no read is reported at its name: E1456 `promise parameter never awaited: await it or return it, or take only what is read`, E1453 `Result parameter not read: read its error or return it, or take only what is read`. A function that needs a collection's size takes the size.
A parameter whose type is inferred from where the function is given (`rs.map((r) => …)`) is no place: k.stored Reads 7 judges it. A parameter typed with a type from a kernel package or a plain npm package is no place for that type's properties.

**Containers.** A `Signal` or `Computed` (k.reactive) of a direct type is direct: a name bound to one is a place, `s.set(p)` gives `p` on, and `s.get()` is a use that keeps the carrier and is judged where it stands.

**Not held.** Stated in k.failures too:
- a property typed as a collection of carriers (`writes: Map<string, Promise<void>>`) in an object-typed parameter: a state object handed to every function that needs one of its fields would be refused wherever another field is such a collection;
- a carrier given to code check does not read (a kernel package, a plain npm package) whose parameter is typed to keep it: that code holds it;
- a store's state (k.store) that holds a `Result`: a store is declared by a schema and read through selectors in other files;
- a parameter a function hands only to itself, or two functions only to each other.

**Rules.** E1456 a promise given where its type is lost, a promise parameter nothing awaits · E1453 the same of a `Result`.

**Conformance.**
- In `modules/m/a.ts`, with `save` typed `() => Promise<void>`, `function ignore(_p: unknown): void {}` and `function hand<T>(_x: T): void {}` in `modules/m/h.ts`: `ignore(save())`, `hand(save())`, `String(save())` and `ignore(Promise.all([save()]))` are one E1456 each at the argument, message `promise given where its type is lost: await it, or type the parameter as a promise`.
- With `rr` typed `() => Result<number, KeelError<'m.t', null>>` and `prr` its `async` twin: `ignore(rr())` is one E1453 at the argument, message `Result given where its type is lost: read its error, or type the parameter as a Result`; `const ps: Promise<unknown>[] = []` with `ps.push(prr())` and `await Promise.all(ps)` is one E1453 at `prr`, that message, and no E1456.
- `function f(): unknown { return save() }` is one E1456 at `save`; `function keep(p: Promise<void>) { return p }` with `await keep(save())` is none.
- `function count(running: Set<Promise<void>>) { return running.size }` is one E1456 at `running`, message `promise parameter never awaited: await it or return it, or take only what is read`; `function add(ps: Promise<void>[], p: Promise<void>): void { ps.push(p) }` is one E1456 at its parameter `ps` and none at `p`, and `add(qs, save())` with `qs` awaited later by `await Promise.all(qs)` is none at the call.
- `const sink = (_b: { r: Result<number, KeelError<'m.t', null>> }) => {}` is one E1453 at `_b`, message `Result parameter not read: read its error or return it, or take only what is read`, and `sink({ r: rr() })` is none at the call; `const show = (b: { r: Result<number, KeelError<'m.t', null>> }) => (b.r.ok ? null : b.r.error)` and `const pass = (b: { r: Result<number, KeelError<'m.t', null>> }) => next(b)`, `next` typed to take that object, are none.
- In `modules/m/Child.tsx`, `function Child(props: { p: Promise<void>; label: string }) { return <Text>{props.label}</Text> }` is one E1456 at `props`; a `Child` that runs `task(ctx, () => props.p)` is none, and `<Child p={save()} label="a" />` in `modules/m/Page.tsx` is none at the attribute in both cases.
- `function unwrapOr(r: Result<number, KeelError<'m.t', null>>, d: number) { return r.ok ? r.value : d }` is one E1453 at `r`.
- With `function box<T>(v: T): { value: T }` in `modules/m/box.ts`: `const x = box(save())` followed by `use(x)`, `use` typed `(n: unknown) => void`, is one E1456 at `x`; followed by `await x.value`, none. `const h = new Holder(save())` with `class Holder { constructor(readonly p: Promise<void>) {} }`, followed by `await h.p`, is none, and followed by nothing, one E1456 at `h`.
- `const g = signal<Promise<void> | null>(null)` with `g.set(save())` and `const p = g.get()` and `if (p !== null) await p` is no E1456.
- `function stash(box: { ps: Promise<void>[] }) { box.ps.push(save()) }` and `function id(job: { id: string; runs: Promise<void>[] }) { return job.id }` are no E1456.
- `function loop(p: Promise<void>): void { loop(p) }` is no E1456.
- `signal<Promise<void> | null>(null).set(save())` and `use([save()].length)` are one E1456 each, at `signal` and at `[`, message `promise not awaited, returned or passed on`.

- `keel explain E1453` names the stored `Result`, the lost type and the unread parameter with what to write, within the explain budget.
