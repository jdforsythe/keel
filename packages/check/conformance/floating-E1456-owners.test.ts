// Spec: k.floating, clause "With `el` an `HTMLElement`, each of these is one E1456 at `async`: `el.addEventListener('click', { async handleEvent() { await save() } })`, `el.addEventListener('click', { handleEvent: async () => { await save() } })` and `el.addEventListener('click', (async () => { await save() }) as () => void)`, message `async listener drops its promise: use a Handler (JSX, on), or out.task in hostCode`; `setTimeout(async () => { await save() }, 0)` and `setInterval(async () => { await save() }, 10)`, message `async function given to a timer: await ctx.clock.after(ms, signal) in a task, or out.task`; `const f: any = async () => { await save() }` and `const g: () => void = async () => { await save() }`, message `async function given where its promise is dropped: await the calls, or take a Handler`."
// Spec: k.floating, clause "`el.addEventListener('click', () => (save(), undefined))` is one E1456 at `save`, message `promise not awaited, returned or passed on`, with no fix."
// Spec: k.floating, clause "In `modules/m/mark.ts`, inside `hostCode({ mount(node, value, out) { … } })`, `node.addEventListener('click', async () => { await save() })` is one E1456 whose fix makes the call `node.addEventListener('click', () => out.task(async () => { await save() }))`, and the fixed file holds no E1456; with the parameter named `host` the fix writes `host.task`; in a `mount(node)` with no third parameter the same call has no fix."
// Spec: k.host-work, clause "In `modules/m/mark.ts`, `node.addEventListener('click', () => out.task(async () => { await save() }))` inside `mount(node, value, out)` is no E1456, and `node.addEventListener('click', async () => { await save() })` there is one (k.floating)."
// k.floating Owners "A raw DOM listener, a timer and an outside library's callback have none"; k.host-work One way "A callback in host element code that the outside world calls is never `async`".
// Seed 1337 (the properties below). The type pass is on. The callbacks are top-level statements of `modules/m/a.ts` after the declarations of stored-support.ts; the host element code is `modules/m/mark.ts`, `hostCode` from `@keel/ui`, with the value type `{ n: number }`.
// The fixture's `any` is source text, built from two halves so this file's own code names none.
// The honest form of the end-to-end fixture `offsiteMark` (packages/testing/conformance/fixtures/e2e/extra-pages.ts) is checked here as well: a raw listener that calls `host.task(reach)`, no E1456 and no E1453.
import { check } from "@keel/check";
import fc from "fast-check";
import { describe, expect, test } from "vitest";
import { applyFix } from "./E1258-support.ts";
import { CHECK_CASE_BOUND } from "./check-time.ts";
import { at } from "./failures-support.ts";
import {
  DROPPED_FN,
  type Files,
  LISTENER,
  SEED,
  STATEMENT,
  STORED,
  TIMER,
  expectDiags,
  expectNone,
  judged,
  proj,
  top,
  want,
} from "./stored-support.ts";

const ANY = "an" + "y";
const CALLBACKS: readonly (readonly [string, string])[] = [
  ["el.addEventListener('click', { async handleEvent() { await save() } })", LISTENER],
  ["el.addEventListener('click', { handleEvent: async () => { await save() } })", LISTENER],
  ["el.addEventListener('click', (async () => { await save() }) as () => void)", LISTENER],
  ["setTimeout(async () => { await save() }, 0)", TIMER],
  ["setInterval(async () => { await save() }, 10)", TIMER],
  [`const f: ${ANY} = async () => { await save() }`, DROPPED_FN],
  ["const g: () => void = async () => { await save() }", DROPPED_FN],
];

/** A callback form over a generated event type and delay, and its message. */
const GENERATED: readonly (readonly [string, string])[] = [
  ["el.addEventListener('TYPE', { async handleEvent() { await save() } })", LISTENER],
  ["el.addEventListener('TYPE', (async () => { await save() }) as () => void)", LISTENER],
  ["setTimeout(async () => { await save() }, MS)", TIMER],
  ["setInterval(async () => { await save() }, MS)", TIMER],
];

const MARK = "modules/m/mark.ts";
const LISTEN = "node.addEventListener('click', async () => { await save() })";
/** `mount` with the parameters `params` and `stmt` as its first statement. */
const mark = (params: string, stmt: string): string =>
  `import { hostCode } from '@keel/ui'\ndeclare const save: () => Promise<void>\nexport const mark = hostCode<{ n: number }, never, undefined>({\n  mount(${params}) {\n    ${stmt}\n    return undefined\n  },\n})\n`;
const e1456 = (files: Files) => judged(files).filter((d) => d.code === "E1456");

describe("k.floating 3: an `async` function at a listener, at a timer and at a name", () => {
  for (const [stmt, message] of CALLBACKS) {
    test(
      `\`${stmt}\` is one E1456 at \`async\`, message \`${message}\``,
      () => {
        expectDiags(proj(top(stmt)), [want("E1456", "async", message)]);
      },
      CHECK_CASE_BOUND,
    );
  }

  test(
    `a timer is \`setTimeout\` or \`setInterval\`: \`delay(async () => { await save() }, 0)\` with \`delay\` declared \`(f: () => void, ms: number) => void\` is one E1456 at \`async\`, message \`${DROPPED_FN}\``,
    () => {
      const head = "declare const delay: (f: () => void, ms: number) => void\n";
      expectDiags(proj(top("delay(async () => { await save() }, 0)", head)), [want("E1456", "async", DROPPED_FN)]);
    },
    CHECK_CASE_BOUND,
  );

  test(
    "`el.addEventListener('click', () => (save(), undefined))` is one E1456 at `save`, message `promise not awaited, returned or passed on`, with no fix",
    () => {
      expectDiags(proj(top("el.addEventListener('click', () => (save(), undefined))")), [
        want("E1456", "save(), undefined", STATEMENT),
      ]);
    },
    CHECK_CASE_BOUND,
  );

  test(
    "for any generated event type and any generated timer delay, an `async` listener object, an `async` listener under a cast and an `async` timer callback are one E1456 each at `async`, with the listener's and the timer's message",
    () => {
      fc.assert(
        fc.property(
          fc.constantFrom("click", "input", "keydown", "blur", "pointerdown"),
          fc.integer({ min: 0, max: 5000 }),
          fc.constantFrom(...GENERATED),
          (type, ms, [shape, message]) => {
            const stmt = shape.replace("TYPE", type).replace("MS", String(ms));
            expectDiags(proj(top(stmt)), [want("E1456", "async", message)], stmt);
          },
        ),
        { seed: SEED, numRuns: 8 },
      );
    },
    CHECK_CASE_BOUND,
  );
});

describe("k.floating Scope and k.host-work: the raw listener in host element code", () => {
  for (const out of ["out", "host"]) {
    test(
      out === "out"
        ? "in `modules/m/mark.ts`, inside `hostCode({ mount(node, value, out) { … } })`, `node.addEventListener('click', async () => { await save() })` is one E1456 whose fix makes the call `node.addEventListener('click', () => out.task(async () => { await save() }))`, and the fixed file holds no E1456"
        : "with the parameter named `host` the fix writes `host.task`",
      () => {
        const files = proj(mark(`node, value, ${out}`, LISTEN), MARK);
        const d = e1456(files);
        expect(d).toHaveLength(1);
        expect(d[0]?.message).toBe(LISTENER);
        expect({ line: d[0]?.line, col: d[0]?.col }).toEqual(at(files[1]?.source ?? "", "async"));
        const fix = d[0]?.fix;
        expect(typeof fix).toBe("string");
        if (fix === undefined) return;
        const patched = applyFix(files, fix);
        expect(patched[1]?.source).toBe(
          mark(
            `node, value, ${out}`,
            `node.addEventListener('click', () => ${out}.task(async () => { await save() }))`,
          ),
        );
        expect(check(patched, {}).diagnostics.filter((x) => x.code === "E1456")).toEqual([]);
      },
      CHECK_CASE_BOUND,
    );
  }

  test(
    "in a `mount(node)` with no third parameter the same call has no fix",
    () => {
      const d = e1456(proj(mark("node", LISTEN), MARK));
      expect(d).toHaveLength(1);
      expect(d[0]?.fix).toBeUndefined();
    },
    CHECK_CASE_BOUND,
  );

  test(
    "in `modules/m/mark.ts`, `node.addEventListener('click', () => out.task(async () => { await save() }))` inside `mount(node, value, out)` is no E1456, and `node.addEventListener('click', async () => { await save() })` there is one (k.floating)",
    () => {
      const honest = proj(
        mark("node, value, out", "node.addEventListener('click', () => out.task(async () => { await save() }))"),
        MARK,
      );
      expect(e1456(honest)).toEqual([]);
      // The honest form compiles: `task` is a member of `out` (k.host-code Code), so no TypeScript error is in the file.
      expect(check(honest, {}).diagnostics.filter((x) => x.code === "E1751")).toEqual([]);
      expect(e1456(proj(mark("node, value, out", LISTEN), MARK))).toHaveLength(1);
    },
    CHECK_CASE_BOUND,
  );

  test(
    "the honest form of a host element's awaiting listener, `go.addEventListener('click', () => host.task(reach), { signal: host.signal })` with `reach` reading its `Result` by `code`, is no E1456 and no E1453 and compiles",
    () => {
      const source = `import { type Infer, attempt, keelError, s } from '@keel/schema'
import { hostCode } from '@keel/ui'
const HostIn = s.object({ n: s.number() })
export const offsiteMark = hostCode<Infer<typeof HostIn>, never, undefined>({
  mount(node, _value, host) {
    const doc = node.ownerDocument
    const go = doc.createElement('button')
    go.id = 'a.offsite.go'
    go.textContent = 'Go'
    const out = doc.createElement('p')
    out.id = 'a.offsite.out'
    out.textContent = 'idle'
    const reach = async (): Promise<void> => {
      const win = doc.defaultView
      if (win === null) return
      const r = await attempt(
        () => win.fetch(['https:/', 'example.org', 'x'].join('/')),
        (x) => (x instanceof TypeError ? keelError.unreachable.make({}) : undefined),
      )
      if (r.ok) out.textContent = 'reached'
      else if (r.error.code === 'keel.unreachable') out.textContent = 'failed'
    }
    go.addEventListener('click', () => host.task(reach), { signal: host.signal })
    node.parentElement?.append(go, out)
    return undefined
  },
})
`;
      const files = proj(source, "modules/m/offsiteMark.ts");
      expectNone(files);
      expect(check(files, {}).diagnostics.filter((x) => x.code === "E1751")).toEqual([]);
    },
    CHECK_CASE_BOUND,
  );

  test(
    "the form that fixture had, a promise pushed into an array read only through `typeof` of an unused reader, is one E1456 at the array's declared name",
    () => {
      const source = `import { hostCode } from '@keel/ui'
declare const reach: () => Promise<void>
export const offsiteMark = hostCode<{ n: number }, never, undefined>({
  mount(node) {
    const go = node.ownerDocument.createElement('button')
    const pending: Promise<unknown>[] = []
    go.addEventListener('click', () => {
      pending.push(reach())
    })
    const settled = async (): Promise<void> => {
      await Promise.all(pending)
    }
    go.dataset.settled = typeof settled
    return undefined
  },
})
`;
      expectDiags(proj(source, "modules/m/offsiteMark.ts"), [want("E1456", "pending: Promise<unknown>[]", STORED)]);
    },
    CHECK_CASE_BOUND,
  );
});
