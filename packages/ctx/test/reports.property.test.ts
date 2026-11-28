// k.ctx Reports: on a client ctx every `error` event reaches every observer taking errors, and the platform's report
// exactly when none of them received it without throwing; none ends unseen and none is reported twice, for any interleaving of observers coming,
// going and throwing, with `reportError` present or missing. A ctx no `mount` or `resume` renders with never reaches
// the platform. Seed 1337.
import fc from "fast-check";
import { afterEach, describe, expect, it } from "vitest";
import { createCtx, observe } from "../src/index.ts";
import { clientCtxs, report } from "../src/internal/index.ts";

const realReport: unknown = Reflect.get(globalThis, "reportError");
const realConsole = console.error;
afterEach(() => {
  Reflect.set(globalThis, "reportError", realReport);
  console.error = realConsole;
});

type Step =
  | { readonly kind: "observe"; readonly throws: boolean }
  | { readonly kind: "unobserve" }
  | { readonly kind: "error" };
const step: fc.Arbitrary<Step> = fc.oneof(
  fc.boolean().map((throws): Step => ({ kind: "observe", throws })),
  fc.constant<Step>({ kind: "unobserve" }),
  fc.constant<Step>({ kind: "error" }),
);

describe("k.ctx Reports", () => {
  it("property: each error on any ctx reaches the observers taking errors or the platform's report, exactly one of them", () => {
    fc.assert(
      fc.property(fc.array(step, { maxLength: 30 }), fc.boolean(), fc.boolean(), (steps, client, hasReportError) => {
        const ctx = createCtx({ mode: "sim", seed: 1337 });
        if (client) clientCtxs.add(ctx);
        const platform: string[] = [];
        Reflect.set(
          globalThis,
          "reportError",
          hasReportError ? (e: Error) => void platform.push(e.message) : undefined,
        );
        console.error = (line: string) => void platform.push(String(line).replace(/^keel\.unexpected /, ""));
        const seen = new Map<string, number>();
        const stops: (() => void)[] = [];
        const throwing: boolean[] = [];
        let n = 0;
        for (const s of steps) {
          if (s.kind === "observe") {
            throwing.push(s.throws);
            stops.push(
              observe(ctx, ["error"], (e) => {
                if (e.kind !== "error") return;
                seen.set(e.error.message, (seen.get(e.error.message) ?? 0) + 1);
                if (s.throws) throw new Error("observer");
              }),
            );
          } else if (s.kind === "unobserve") {
            throwing.shift();
            stops.shift()?.();
          } else {
            const message = `m${n++}`;
            const watching = stops.length;
            report(ctx, { kind: "error", error: { code: "keel.unexpected", message, data: {} } });
            const byObservers = seen.get(message) ?? 0;
            const byPlatform = platform.filter((m) => m === message).length;
            // An observer that throws on the event has not taken it (k.ctx Reports).
            const took = throwing.some((t) => !t);
            expect(byObservers).toBe(watching);
            if (took) expect(byPlatform).toBe(0);
            else {
              // Any ctx: `reportError` on a client one where it is a function, else one `console.error` line.
              expect(byPlatform).toBe(1);
            }
          }
        }
      }),
      { seed: 1337, numRuns: 200 },
    );
  });
});
