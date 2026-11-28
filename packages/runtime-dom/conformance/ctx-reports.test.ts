import { setImmediate } from "node:timers";
// @vitest-environment happy-dom
// Spec: k.ctx, clause "On a client ctx with no observer, a task's rejection with `Error('x')` in a scope with no `onError` calls `globalThis.reportError` once with an `Error` whose message is `Error: x`; with an `['error']` observer, the observer gets the `error` event and `reportError` is not called; where `globalThis.reportError` is not a function, `console.error` gets one line `keel.unexpected Error: x`."
// Spec: k.ctx, clause "On a client ctx with an `observe(ctx, ['net'], fn)` observer (std-offline's `drain` running among them), that rejection calls `reportError` once and `fn` never; with an `observe(ctx, '*', fn)` observer, `fn` gets the `error` event and `reportError` is called once too."
// k.fallbacks, Boundaries "A handler's promise that rejects after its Boundary is disposed is reported to the ctx as the root Boundary reports (k.ctx Reports), with no fallback."
// Seed: 1337 (fc.assert below). This file is in runtime-dom because the client ctx is one `mount` builds from the ctx it is given and the invariant ranges over a handler's rejection too; @keel/ctx's own folder cannot import `mount`.
// The client ctx is the very ctx given to `mount(C, el, { ctx })`. A native shell's entry has no DOM host here: its case is untestable in this folder.
// A task made in a mounted component has the mount's root Boundary above it, which takes the rejection (k.task Failures: the nearest `onError` from the scope up, a `Boundary`'s among them); the cases reach the ctx's report with a scope made where none runs: `scope` called outside any render, after `mount`.
// ASSUMPTION (spec silent): `console.error` is replaced by a recorder, and "one line" is one call whose only argument is the line.
// Time: no timers; a macrotask turn is `setImmediate` of node:timers and rejections are settled by hand.
import "@keel/ctx/sim";
import { createCtx, observe } from "@keel/ctx";
import type { CtxEvent } from "@keel/ctx";
import { scope, task } from "@keel/reactive";
import { mount } from "@keel/runtime-dom";
import { boundary, clone, on, template } from "@keel/runtime-dom/ops";
import fc from "fast-check";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { SEED, click, flush } from "./fixtures.ts";

const turn = (): Promise<void> => new Promise<void>((r) => setImmediate(r));
const node = (html: string): Element => clone(template(html));

const realReport = Reflect.get(globalThis, "reportError");
const realConsoleError = console.error;
const reports: unknown[] = [];
const lines: unknown[][] = [];
beforeEach(() => {
  reports.length = 0;
  lines.length = 0;
  Reflect.set(globalThis, "reportError", (e: unknown): void => {
    reports.push(e);
  });
  console.error = (...args: unknown[]): void => {
    lines.push(args);
  };
});
afterEach(() => {
  Reflect.set(globalThis, "reportError", realReport);
  console.error = realConsoleError;
});
const withoutReportError = (): void => {
  Reflect.set(globalThis, "reportError", undefined);
};

const messageOf = (e: unknown): unknown =>
  typeof e === "object" && e !== null ? Reflect.get(e, "message") : undefined;
const errorEvents = (events: readonly CtxEvent[]): CtxEvent[] => events.filter((e) => e.kind === "error");

/** Mounts a root whose component runs `body` inside its scope; returns what a test needs to settle it. */
function mounted(ctx: ReturnType<typeof createCtx>, body: () => void) {
  const host = document.createElement("div");
  const off = mount(
    () => {
      body();
      return node('<div id="root"></div>');
    },
    host,
    { ctx },
  );
  return { host, off };
}

describe("k.ctx Reports: a task's rejection with `Error('x')` on a client ctx", () => {
  const rejectX = (ctx: ReturnType<typeof createCtx>) => () => {
    mounted(ctx, () => {});
    scope(
      () => {
        task(ctx, async () => {
          throw new Error("x");
        });
      },
      { detached: true },
    );
  };

  test("with no observer calls `globalThis.reportError` once with an `Error` whose message is `Error: x`", async () => {
    const ctx = createCtx({ mode: "sim", seed: SEED });
    rejectX(ctx)();
    for (let i = 0; i < 8; i++) await flush();
    await turn();
    expect(reports).toHaveLength(1);
    expect(reports[0]).toBeInstanceOf(Error);
    expect(messageOf(reports[0])).toBe("Error: x");
    expect(lines).toEqual([]);
  });

  test("with an `['error']` observer, the observer gets the `error` event and `reportError` is not called", async () => {
    const ctx = createCtx({ mode: "sim", seed: SEED });
    const events: CtxEvent[] = [];
    observe(ctx, ["error"], (e) => events.push(e));
    rejectX(ctx)();
    for (let i = 0; i < 8; i++) await flush();
    await turn();
    const errors = errorEvents(events);
    expect(errors).toHaveLength(1);
    expect(errors[0]).toMatchObject({ error: { code: "keel.unexpected", message: "Error: x" } });
    expect(reports).toEqual([]);
    expect(lines).toEqual([]);
  });

  test("where `globalThis.reportError` is not a function, `console.error` gets one line `keel.unexpected Error: x`", async () => {
    withoutReportError();
    const ctx = createCtx({ mode: "sim", seed: SEED });
    rejectX(ctx)();
    for (let i = 0; i < 8; i++) await flush();
    await turn();
    expect(lines).toEqual([["keel.unexpected Error: x"]]);
    expect(reports).toEqual([]);
  });

  test("an observer added later still receives the event that went to `reportError`", async () => {
    const ctx = createCtx({ mode: "sim", seed: SEED });
    rejectX(ctx)();
    for (let i = 0; i < 8; i++) await flush();
    await turn();
    expect(reports).toHaveLength(1);
    const events: CtxEvent[] = [];
    observe(ctx, ["error"], (e) => events.push(e));
    const errors = errorEvents(events);
    expect(errors).toHaveLength(1);
    expect(errors[0]).toMatchObject({ error: { message: "Error: x" } });
  });
});

type Origin =
  | "task-no-onError"
  | "task-after-dispose"
  | "onError-throws"
  | "handler-after-boundary-gone"
  | "task-in-boundary-gone";
const ORIGINS: readonly Origin[] = [
  "task-no-onError",
  "task-after-dispose",
  "onError-throws",
  "handler-after-boundary-gone",
  "task-in-boundary-gone",
];

/** Makes one error arise at `origin` on `ctx` and settles everything; the error's text is `Error: <msg>` or `Error: again`. */
async function arise(origin: Origin, ctx: ReturnType<typeof createCtx>, msg: string): Promise<void> {
  let reject: (e: unknown) => void = () => {};
  const pending = (): Promise<void> =>
    new Promise<void>((_, r) => {
      reject = r;
    });
  if (origin === "task-no-onError") {
    mounted(ctx, () => {});
    scope(
      () => {
        task(ctx, async () => {
          throw new Error(msg);
        });
      },
      { detached: true },
    );
  } else if (origin === "task-after-dispose") {
    const m = mounted(ctx, () => {
      task(ctx, pending);
    });
    await flush();
    m.off();
    reject(new Error(msg));
  } else if (origin === "onError-throws") {
    mounted(ctx, () => {
      scope(
        () => {
          task(ctx, async () => {
            throw new Error(msg);
          });
        },
        {
          onError: () => {
            throw new Error(msg);
          },
        },
      );
    });
  } else if (origin === "handler-after-boundary-gone") {
    const host = document.createElement("div");
    const off = mount(
      () => {
        const root = node('<div id="root"><i id="mid"></i></div>');
        const mid = root.querySelector("#mid");
        if (mid === null) throw new Error("fixture: no #mid");
        boundary(
          mid,
          () => {
            const r = node('<div><button id="bad" data-k="bad">x</button></div>');
            on("bad", "click", pending);
            return r;
          },
          () => node("<p>fell</p>"),
        );
        return root;
      },
      host,
      { ctx },
    );
    const b = host.querySelector("#bad");
    if (b === null) throw new Error("fixture: no #bad");
    click(b);
    await flush();
    off();
    reject(new Error(msg));
  } else {
    const host = document.createElement("div");
    const off = mount(
      () => {
        const root = node('<div id="root"><i id="mid"></i></div>');
        const mid = root.querySelector("#mid");
        if (mid === null) throw new Error("fixture: no #mid");
        boundary(
          mid,
          () => {
            task(ctx, pending);
            return node("<p>body</p>");
          },
          () => node("<p>fell</p>"),
        );
        return root;
      },
      host,
      { ctx },
    );
    await flush();
    off();
    reject(new Error(msg));
  }
  for (let i = 0; i < 12; i++) await flush();
  await turn();
}

describe("k.ctx Reports: each error reaches exactly one of an observer or `reportError`", () => {
  test("for an error arising at any generated origin, with or without an observer, the observer or `reportError` gets it, never both and never neither", async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.constantFrom(...ORIGINS),
        fc.boolean(),
        fc.stringMatching(/^[a-z]{1,8}$/),
        async (origin, observed, msg) => {
          reports.length = 0;
          const ctx = createCtx({ mode: "sim", seed: SEED });
          const events: CtxEvent[] = [];
          if (observed) observe(ctx, ["error"], (e) => events.push(e));
          await arise(origin, ctx, msg);
          const seen = errorEvents(events).length;
          expect(seen + reports.length, origin).toBe(1);
          expect(seen, origin).toBe(observed ? 1 : 0);
          expect(reports.length, origin).toBe(observed ? 0 : 1);
          if (!observed) expect(messageOf(reports[0])).toBe(`Error: ${msg}`);
        },
      ),
      { seed: SEED, numRuns: 40 },
    );
  });

  test("with `reportError` missing, each error reaches exactly one of the observer or one `console.error` line `keel.unexpected <message>`", async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.constantFrom(...ORIGINS),
        fc.boolean(),
        fc.stringMatching(/^[a-z]{1,8}$/),
        async (origin, observed, msg) => {
          lines.length = 0;
          withoutReportError();
          const ctx = createCtx({ mode: "sim", seed: SEED });
          const events: CtxEvent[] = [];
          if (observed) observe(ctx, ["error"], (e) => events.push(e));
          await arise(origin, ctx, msg);
          const seen = errorEvents(events).length;
          expect(seen + lines.length, origin).toBe(1);
          if (!observed) expect(lines[0]).toEqual([`keel.unexpected Error: ${msg}`]);
        },
      ),
      { seed: SEED, numRuns: 40 },
    );
  });

  test("a handler's promise that rejects after its Boundary is disposed is reported to the ctx with no fallback", async () => {
    const ctx = createCtx({ mode: "sim", seed: SEED });
    const events: CtxEvent[] = [];
    observe(ctx, ["error"], (e) => events.push(e));
    let reject: (e: unknown) => void = () => {};
    const fell: unknown[] = [];
    const host = document.createElement("div");
    const off = mount(
      () => {
        const root = node('<div id="root"><i id="mid"></i></div>');
        const mid = root.querySelector("#mid");
        if (mid === null) throw new Error("fixture: no #mid");
        boundary(
          mid,
          () => {
            const r = node('<div><button id="bad" data-k="bad">x</button></div>');
            on(
              "bad",
              "click",
              () =>
                new Promise<void>((_, rej) => {
                  reject = rej;
                }),
            );
            return r;
          },
          (e) => {
            fell.push(e);
            return node('<p id="fell">fell</p>');
          },
        );
        return root;
      },
      host,
      { ctx },
    );
    const b = host.querySelector("#bad");
    if (b === null) throw new Error("fixture: no #bad");
    click(b);
    await flush();
    off();
    reject(new Error("gone"));
    for (let i = 0; i < 12; i++) await flush();
    expect(fell).toEqual([]);
    expect(host.querySelector("#fell")).toBeNull();
    const errors = errorEvents(events);
    expect(errors).toHaveLength(1);
    expect(errors[0]).toMatchObject({ error: { code: "keel.unexpected", message: "Error: gone" } });
    expect(reports).toEqual([]);
  });
});

describe("k.ctx Reports: the very ctx given to `mount`", () => {
  test("an observer on the very ctx given to `mount` receives the `keel.unexpected` error a task reports, and the ctx has no copy", async () => {
    const ctx = createCtx({ mode: "sim", seed: SEED });
    const events: CtxEvent[] = [];
    observe(ctx, ["error"], (e) => events.push(e));
    mounted(ctx, () => {});
    scope(
      () => {
        task(ctx, async () => {
          throw new Error("same");
        });
      },
      { detached: true },
    );
    for (let i = 0; i < 8; i++) await flush();
    await turn();
    expect(errorEvents(events)).toHaveLength(1);
    expect(reports).toEqual([]);
  });
});

describe("k.ctx Reports: only an observer naming `'error'` takes errors", () => {
  const rejectX = (ctx: ReturnType<typeof createCtx>) => async (): Promise<void> => {
    mounted(ctx, () => {});
    scope(
      () => {
        task(ctx, async () => {
          throw new Error("x");
        });
      },
      { detached: true },
    );
    for (let i = 0; i < 8; i++) await flush();
    await turn();
  };

  test("with an `observe(ctx, ['net'], fn)` observer, that rejection calls `reportError` once and `fn` never", async () => {
    const ctx = createCtx({ mode: "sim", seed: SEED });
    const seen: CtxEvent[] = [];
    observe(ctx, ["net"], (e) => seen.push(e));
    await rejectX(ctx)();
    expect(reports).toHaveLength(1);
    expect(messageOf(reports[0])).toBe("Error: x");
    expect(seen).toEqual([]);
  });

  test("with an `observe(ctx, '*', fn)` observer, `fn` gets the `error` event and `reportError` is called once too", async () => {
    const ctx = createCtx({ mode: "sim", seed: SEED });
    const seen: CtxEvent[] = [];
    observe(ctx, "*", (e) => seen.push(e));
    await rejectX(ctx)();
    expect(errorEvents(seen)).toHaveLength(1);
    expect(reports).toHaveLength(1);
    expect(messageOf(reports[0])).toBe("Error: x");
  });

  test("for any generated set of observers, `reportError` is called once exactly when none names `'error'`, and every observer that names it or `'*'` receives the event", async () => {
    type Kind = "nav" | "fire" | "resource" | "save" | "net" | "error";
    type Kinds = "*" | [Kind, ...Kind[]];
    const kind = fc.constantFrom<Kind>("nav", "fire", "resource", "save", "net");
    const observer: fc.Arbitrary<Kinds> = fc.oneof(
      fc.constant<Kinds>("*"),
      fc.tuple(kind, fc.array(kind)).map((t): Kinds => [t[0], ...t[1]]),
      fc.array(kind).map((ks): Kinds => ["error", ...ks]),
    );
    await fc.assert(
      fc.asyncProperty(fc.array(observer, { maxLength: 4 }), async (observers) => {
        reports.length = 0;
        const ctx = createCtx({ mode: "sim", seed: SEED });
        const got: CtxEvent[][] = observers.map(() => []);
        observers.forEach((kinds, i) => {
          const into = got[i];
          if (into === undefined) return;
          observe(ctx, kinds, (e) => into.push(e));
        });
        await rejectX(ctx)();
        const takes = observers.some((k) => k !== "*" && k.includes("error"));
        expect(reports.length, JSON.stringify(observers)).toBe(takes ? 0 : 1);
        observers.forEach((kinds, i) => {
          const n = errorEvents(got[i] ?? []).length;
          expect(n, JSON.stringify(kinds)).toBe(kinds === "*" || kinds.includes("error") ? 1 : 0);
        });
      }),
      { seed: SEED, numRuns: 25 },
    );
  });
});
