// Spec: k.ctx, clause "On a bare `createCtx({})` ctx and on a sim ctx, with no observer taking errors, a task's rejection with `Error('x')` writes one line `keel.unexpected Error: x` to `console.error`; with an `['error']` observer, none."
// Seed 1337 (the property below). A `keel.unexpected` error event is made with `report` of `@keel/ctx/internal`, as observe-kept-errors.test.ts makes events; a task's own rejection on a bare and a sim ctx is asserted in packages/reactive/conformance/task-console-error.test.ts, because @keel/ctx cannot import @keel/reactive.
// ASSUMPTION (spec silent): `console.error` is replaced by a recorder, and "one line" is one call whose only argument is the line.
// ASSUMPTION (spec silent): the bare `createCtx({})` is asserted for its mode whatever the environment gives it; where it is real it needs no window for this report.
import { type CtxEvent, createCtx, observe } from "@keel/ctx";
import { report } from "@keel/ctx/internal";
import fc from "fast-check";
import { afterEach, beforeEach, describe, expect, test } from "vitest";

const SEED = 1337;
const lines: unknown[][] = [];
const realConsoleError = console.error;
beforeEach(() => {
  lines.length = 0;
  console.error = (...args: unknown[]): void => {
    lines.push(args);
  };
});
afterEach(() => {
  console.error = realConsoleError;
});

const unexpected = (message: string): CtxEvent => ({
  kind: "error",
  error: { code: "keel.unexpected", message, data: { at: "" } },
});
type Kind = "nav" | "fire" | "resource" | "save" | "net" | "error";
type Kinds = "*" | [Kind, ...Kind[]];
const kind = fc.constantFrom<Kind>("nav", "fire", "resource", "save", "net");
const withoutError: fc.Arbitrary<Kinds> = fc.oneof(
  fc.constant<Kinds>("*"),
  fc.tuple(kind, fc.array(kind)).map((t): Kinds => [t[0], ...t[1]]),
);
const makers = [
  ["a bare `createCtx({})` ctx", () => createCtx({})],
  ["a sim ctx", () => createCtx({ mode: "sim", seed: SEED })],
] as const;

describe("k.ctx Reports: an error no observer takes, on a bare or sim ctx", () => {
  for (const [name, make] of makers) {
    test(`on ${name}, with no observer taking errors, a \`keel.unexpected\` error of \`Error('x')\` writes one line \`keel.unexpected Error: x\` to \`console.error\`; with an \`['error']\` observer, none`, () => {
      const ctx = make();
      report(ctx, unexpected("Error: x"));
      expect(lines).toEqual([["keel.unexpected Error: x"]]);
      lines.length = 0;
      const taken = make();
      const seen: CtxEvent[] = [];
      observe(taken, ["error"], (e) => seen.push(e));
      report(taken, unexpected("Error: x"));
      expect(lines).toEqual([]);
      expect(seen).toHaveLength(1);
    });
  }

  test("for any generated message and any generated observer set naming no `'error'`, the error writes exactly one line `keel.unexpected <message>` and an `'*'` observer still receives it", () => {
    fc.assert(
      fc.property(
        fc.stringMatching(/^[A-Za-z0-9 :]{1,20}$/),
        fc.array(withoutError, { maxLength: 4 }),
        fc.boolean(),
        (message, observers, sim) => {
          lines.length = 0;
          const ctx = sim ? createCtx({ mode: "sim", seed: SEED }) : createCtx({});
          const got: CtxEvent[][] = observers.map(() => []);
          observers.forEach((kinds, i) => {
            const into = got[i];
            if (into !== undefined) observe(ctx, kinds, (e) => into.push(e));
          });
          report(ctx, unexpected(message));
          expect(lines, JSON.stringify(observers)).toEqual([[`keel.unexpected ${message}`]]);
          observers.forEach((kinds, i) => {
            const n = (got[i] ?? []).filter((e) => e.kind === "error").length;
            expect(n, JSON.stringify(kinds)).toBe(kinds === "*" ? 1 : 0);
          });
        },
      ),
      { seed: SEED, numRuns: 40 },
    );
  });

  test("for any generated observer set holding one naming `'error'`, no line is written", () => {
    fc.assert(
      fc.property(fc.array(withoutError, { maxLength: 3 }), fc.array(kind, { maxLength: 3 }), (others, extra) => {
        lines.length = 0;
        const ctx = createCtx({ mode: "sim", seed: SEED });
        for (const kinds of others) observe(ctx, kinds, () => {});
        observe(ctx, ["error", ...extra], () => {});
        report(ctx, unexpected("Error: y"));
        expect(lines).toEqual([]);
      }),
      { seed: SEED, numRuns: 25 },
    );
  });

  test("an error whose code is not `keel.unexpected` writes no line", () => {
    const ctx = createCtx({ mode: "sim", seed: SEED });
    report(ctx, { kind: "error", error: { code: "orders.locked", message: "m", data: null } });
    expect(lines).toEqual([]);
  });
});
