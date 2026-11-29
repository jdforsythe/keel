// Spec: k.stored, clause "These are no E1456 and no E1453: `const ps = [1, 2].map(() => save())` with `await Promise.all(ps)`; `const ps: Promise<void>[] = []` with `ps.push(save())` and `while (ps.length > 0) await ps.shift()`; a module-level `const queue: Promise<void>[] = []` with an exported object whose method `add` runs `queue.push(save())` and whose `async` method `drain` runs `await Promise.all(queue.splice(0))`; `const running = new Set<Promise<void>>()` with `running.add(save())`, `await Promise.race(running)` and `await Promise.all(running)`; `let busy: Promise<void> | null = null` with an exported `run` that runs `if (busy !== null) return busy`, `busy = save()` and `return busy`."
// Spec: k.stored, clause "In `modules/m/once.ts`, `const inflight = new Map<string, Promise<number>>()` and an exported `once(key)` that runs `const hit = inflight.get(key)`, `if (hit !== undefined) return hit`, `const p = load(key)`, `inflight.set(key, p)` and `return p`, with `load` typed `(key: string) => Promise<number>`, is no E1456."
// k.stored Reads, positions 1 to 7; k.floating 5 for the race; k.failures Sinks 2 for a returned `Result`; k.floating Owners for the debounced save.
// Seed 1337 (the property below). The type pass is on. The clause's patterns are asserted as it writes them; the others are the honest patterns a rule on stored carriers must keep, each written in full: a batch of `Result`s, a queue drained by `shift` behind an exported object, a busy guard cleared in `finally`, a pool, a retry, a function returning a `Result`, a promise a module starts once, a race with a timer, and a debounced save in its two task forms.
// Work serialised in order: k.stored Least set "A move in a cycle reads nothing" refuses a promise chain only moved into itself (`chain = chain.then(f)`), and an awaited chain is read (Reads 1); a queue of steps keeps functions, and "A function type … keep[s] none", so it is no place.
// Background work on a server parked in a field: k.given Lost "A value that initializes or is assigned to a name or property whose written type keeps none … is refused at the value", and "`Promise<unknown>` for a promise of a `Result`" keeps none of the `Result`; the holder is `declare`d, so it is no place (k.stored Places).
// The debounced save in host element code calls `out.task` (k.host-work); the app form awaits `ctx.clock.after(300, signal)` in a task's work (k.floating Owners).
import fc from "fast-check";
import { describe, test } from "vitest";
import { CHECK_CASE_BOUND } from "./check-time.ts";
import {
  A,
  HEAD,
  R,
  RESULT_STORED_LOST,
  SEED,
  STORED,
  expectDiags,
  expectNone,
  inFn,
  proj,
  top,
  want,
} from "./stored-support.ts";

const CLAUSE: readonly (readonly [string, string])[] = [
  [
    "`const ps = [1, 2].map(() => save())` with `await Promise.all(ps)`",
    inFn("const ps = [1, 2].map(() => save())\nawait Promise.all(ps)"),
  ],
  [
    "`const ps: Promise<void>[] = []` with `ps.push(save())` and `while (ps.length > 0) await ps.shift()`",
    inFn("const ps: Promise<void>[] = []\nps.push(save())\nwhile (ps.length > 0) await ps.shift()"),
  ],
  [
    "a module-level `const queue: Promise<void>[] = []` with an exported object whose method `add` runs `queue.push(save())` and whose `async` method `drain` runs `await Promise.all(queue.splice(0))`",
    top(
      "const queue: Promise<void>[] = []\nexport const uploads = {\n  add() {\n    queue.push(save())\n  },\n  async drain() {\n    await Promise.all(queue.splice(0))\n  },\n}",
    ),
  ],
  [
    "`const running = new Set<Promise<void>>()` with `running.add(save())`, `await Promise.race(running)` and `await Promise.all(running)`",
    inFn(
      "const running = new Set<Promise<void>>()\nrunning.add(save())\nawait Promise.race(running)\nawait Promise.all(running)",
    ),
  ],
  [
    "`let busy: Promise<void> | null = null` with an exported `run` that runs `if (busy !== null) return busy`, `busy = save()` and `return busy`",
    top(
      "let busy: Promise<void> | null = null\nexport function run() {\n  if (busy !== null) return busy\n  busy = save()\n  return busy\n}",
    ),
  ],
];

const ONCE = `declare const load: (key: string) => Promise<number>
const inflight = new Map<string, Promise<number>>()
export function once(key: string) {
  const hit = inflight.get(key)
  if (hit !== undefined) return hit
  const p = load(key)
  inflight.set(key, p)
  return p
}
`;

const OTHERS: readonly (readonly [string, string, string])[] = [
  [
    "a batch of `Result`s: `const rs = await Promise.all(orders.map((o) => loadOne(o)))` with `for (const r of rs) if (!r.ok) return r`",
    A,
    inFn(
      "const rs = await Promise.all(orders.map((o) => loadOne(o)))\nfor (const r of rs) if (!r.ok) return r\nreturn undefined",
      `declare const orders: readonly string[]\ndeclare const loadOne: (o: string) => Promise<${R}>\n`,
    ),
  ],
  [
    "a queue drained by `shift` behind an exported object: `add` runs `queue.push(save())`, `drain` runs `while (queue.length > 0) await queue.shift()`",
    "modules/m/uploads.ts",
    top(
      "const queue: Promise<void>[] = []\nexport const uploads = {\n  add() {\n    queue.push(save())\n  },\n  async drain() {\n    while (queue.length > 0) await queue.shift()\n  },\n}",
    ),
  ],
  [
    "a busy guard cleared in `finally`: `busy = save().finally(() => { busy = null })` and `return busy` in an exported `saveOnce(): Promise<void>`",
    "modules/m/saveOnce.ts",
    top(
      "let busy: Promise<void> | null = null\nexport function saveOnce(): Promise<void> {\n  if (busy !== null) return busy\n  busy = save().finally(() => {\n    busy = null\n  })\n  return busy\n}",
    ),
  ],
  [
    "a pool: each job's promise added to `running`, `if (running.size >= 4) await Promise.race(running)` in the loop and `await Promise.all(running)` after it",
    A,
    inFn(
      "const running = new Set<Promise<void>>()\nfor (const job of jobs) {\n  const p = job()\n  running.add(p)\n  if (running.size >= 4) await Promise.race(running)\n}\nawait Promise.all(running)",
      "declare const jobs: readonly (() => Promise<void>)[]\n",
    ),
  ],
  [
    "a retry: `let r = await prr()`, `for (let i = 0; !r.ok && i < 3; i++) r = await prr()` and `return r`",
    A,
    inFn("let r = await prr()\nfor (let i = 0; !r.ok && i < 3; i++) r = await prr()\nreturn r"),
  ],
  [
    "a function returning a `Result`: `const r = rr()`, `if (!r.ok) return r` and `return ok(r.value + 1)`",
    "modules/m/next.ts",
    `import { ok } from '@keel/schema'\n${HEAD}export function next(): ${R} {\n  const r = rr()\n  if (!r.ok) return r\n  return ok(r.value + 1)\n}\n`,
  ],
  [
    "a promise a module starts once behind a function: `const started = save()` beside `export const ready = () => started`",
    "modules/m/ready.ts",
    top("const started = save()\nexport const ready = () => started"),
  ],
  [
    "a race with a timer, each operand a name awaited again after the race: `await Promise.race([work, timer])`, `await work`, `await timer`",
    A,
    inFn(
      "const work = save()\nconst timer = later()\nawait Promise.race([work, timer])\nawait work\nawait timer",
      "declare const later: () => Promise<void>\n",
    ),
  ],
  [
    "a debounced save in app code: a task whose work awaits `ctx.clock.after(300, signal)` and then `save()`",
    "modules/m/debounce.ts",
    `import { task } from '@keel/reactive'\nimport type { Ctx } from '@keel/ctx'\n${HEAD}export function start(ctx: Ctx): void {\n  task(ctx, async (signal) => {\n    await ctx.clock.after(300, signal)\n    await save()\n  })\n}\n`,
  ],
  [
    "a debounced save in host element code: `setTimeout(() => out.task(() => save()), 300)` inside `mount(node, value, out)`",
    "modules/m/mark.ts",
    `import { hostCode } from '@keel/ui'\n${HEAD}export const mark = hostCode<{ n: number }, never, undefined>({\n  mount(node, value, out) {\n    setTimeout(() => out.task(() => save()), 300)\n    return undefined\n  },\n})\n`,
  ],
];

describe("k.stored: the honest patterns keep a form", () => {
  for (const [name, source] of CLAUSE) {
    test(
      `${name} is no E1456 and no E1453`,
      () => {
        expectNone(proj(source));
      },
      CHECK_CASE_BOUND,
    );
  }

  test(
    "in `modules/m/once.ts`, `const inflight = new Map<string, Promise<number>>()` and an exported `once(key)` that runs `const hit = inflight.get(key)`, `if (hit !== undefined) return hit`, `const p = load(key)`, `inflight.set(key, p)` and `return p`, with `load` typed `(key: string) => Promise<number>`, is no E1456",
    () => {
      expectNone(proj(ONCE, "modules/m/once.ts"));
    },
    CHECK_CASE_BOUND,
  );

  for (const [name, path, source] of OTHERS) {
    test(
      `${name} is no E1456 and no E1453`,
      () => {
        expectNone(proj(source, path));
      },
      CHECK_CASE_BOUND,
    );
  }

  test(
    "for any generated number of promises stored and any generated way of awaiting them all (`Promise.all`, a `for…of` that awaits each, a `shift` drain, a `splice` drain), the store is no E1456",
    () => {
      fc.assert(
        fc.property(
          fc.integer({ min: 1, max: 4 }),
          fc.constantFrom(
            "await Promise.all(ps)",
            "for (const p of ps) await p",
            "while (ps.length > 0) await ps.shift()",
            "await Promise.all(ps.splice(0))",
          ),
          (n, drain) => {
            const body = [
              "const ps: Promise<void>[] = []",
              ...Array.from({ length: n }, () => "ps.push(save())"),
              drain,
            ].join("\n");
            expectNone(proj(inFn(body)), drain);
          },
        ),
        { seed: SEED, numRuns: 8 },
      );
    },
    CHECK_CASE_BOUND,
  );
});

const CHAIN =
  "let chain: Promise<void> = Promise.resolve()\nchain = chain.then(() => save())\nchain = chain.then(() => save())";
const STEPS = `const steps: (() => Promise<void>)[] = []
export const work = {
  add(step: () => Promise<void>) {
    steps.push(step)
  },
  async drain() {
    while (steps.length > 0) {
      const step = steps.shift()
      if (step !== undefined) await step()
    }
  },
}`;
const hub = (type: string): string =>
  inFn("hub.delivering = prr()", `declare const hub: { delivering: ${type} | undefined }\n`);

describe("k.stored: work serialised in order, and background work parked on a server", () => {
  test(
    `\`chain = chain.then(() => save())\` written twice after \`let chain: Promise<void> = Promise.resolve()\` is one E1456 at \`chain\`, message \`${STORED}\``,
    () => {
      expectDiags(proj(inFn(CHAIN)), [want("E1456", "chain: Promise<void>", STORED)]);
    },
    CHECK_CASE_BOUND,
  );

  test(
    "that chain followed by `await chain` is no E1456 and no E1453",
    () => {
      expectNone(proj(inFn(`${CHAIN}\nawait chain`)));
    },
    CHECK_CASE_BOUND,
  );

  test(
    "an exported queue of steps, `add` pushing a `() => Promise<void>` and `drain` awaiting each step it shifts in order, is no E1456 and no E1453",
    () => {
      expectNone(proj(top(STEPS), "modules/m/work.ts"));
    },
    CHECK_CASE_BOUND,
  );

  test(
    `\`hub.delivering = prr()\` into a field typed \`Promise<unknown> | undefined\` is one E1453 at \`prr\`, message \`${RESULT_STORED_LOST}\`, and no E1456`,
    () => {
      expectDiags(proj(hub("Promise<unknown>")), [want("E1453", "prr()", RESULT_STORED_LOST)]);
    },
    CHECK_CASE_BOUND,
  );

  test(
    "`hub.delivering = prr()` into a field typed as a promise of the `Result` is no E1456 and no E1453",
    () => {
      expectNone(proj(hub(`Promise<${R}>`)));
    },
    CHECK_CASE_BOUND,
  );

  test(
    "for any generated number of links, a chain only moved into itself is one E1456 at its name and the same chain awaited once at the end is none",
    () => {
      fc.assert(
        fc.property(fc.integer({ min: 1, max: 5 }), (n) => {
          const body = [
            "let chain: Promise<void> = Promise.resolve()",
            ...Array.from({ length: n }, () => "chain = chain.then(() => save())"),
          ].join("\n");
          expectDiags(proj(inFn(body)), [want("E1456", "chain: Promise<void>", STORED)], body);
          expectNone(proj(inFn(`${body}\nawait chain`)), body);
        }),
        { seed: SEED, numRuns: 5 },
      );
    },
    CHECK_CASE_BOUND,
  );
});
