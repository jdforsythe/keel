// @vitest-environment happy-dom
// Spec: k.host-code, clause "`out.frame(step)` in `mount` calls `step` once per animation frame; after `step` returns `false` it is not called again, and after the element is removed through an `If` it is not called again."
// Seed: 1337 (the property varies the count of frames stepped).
// Assumed: as host-support.ts says, an animation frame is the manual `requestAnimationFrame` queue the support file stubs (`frames.step()` runs the callbacks queued at that moment).
import { If, mount } from "@keel/runtime-dom";
import { Host, hostCode } from "@keel/ui";
import fc from "fast-check";
import { afterEach, describe, expect, test, vi } from "vitest";
import { cleanup, host, signal } from "./host-dom.ts";
import { Points, SEED, flush, frames, simCtx } from "./host-support.ts";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

type Out = { frame(step: (dt: number) => boolean | void): void };
const probeFrame = (until: number) => {
  const calls: number[] = [];
  const code = hostCode({
    mount(_node: HTMLElement, _value: { points: readonly number[] }, out: Out) {
      out.frame((dt) => {
        calls.push(dt);
        return calls.length < until;
      });
      return {};
    },
  });
  return { calls, code };
};
const element = (code: Parameters<typeof Host>[0]["code"]): Node =>
  Host({ id: "h.chart", role: "img", label: "Chart", input: Points, value: { points: [1] }, code });

describe("k.host-code Motion: out.frame", () => {
  test("`step` is called once per animation frame, and after it returns `false` it is not called again", async () => {
    const f = frames();
    const { calls, code } = probeFrame(3);
    mount(() => element(() => Promise.resolve(code)), host(), { ctx: simCtx() });
    await flush();
    for (let i = 1; i <= 3; i++) {
      f.step();
      expect(calls).toHaveLength(i);
    }
    f.step();
    f.step();
    expect(calls).toHaveLength(3);
  });

  test("after the element is removed through an `If`, `step` is not called again", async () => {
    const f = frames();
    const { calls, code } = probeFrame(Number.POSITIVE_INFINITY);
    const on = signal(true);
    mount(
      () =>
        If({
          get when() {
            return on.get();
          },
          children: () => element(() => Promise.resolve(code)),
        }),
      host(),
      { ctx: simCtx() },
    );
    await flush();
    f.step();
    expect(calls).toHaveLength(1);
    on.set(false);
    await flush();
    f.step();
    f.step();
    expect(calls).toHaveLength(1);
  });

  test("`step` runs `n` times for `n` frames while it returns nothing (property)", async () => {
    await fc.assert(
      fc.asyncProperty(fc.integer({ min: 0, max: 20 }), async (n) => {
        const f = frames();
        const { calls, code } = probeFrame(Number.POSITIVE_INFINITY);
        const root = host();
        const off = mount(() => element(() => Promise.resolve(code)), root, { ctx: simCtx() });
        await flush();
        for (let i = 0; i < n; i++) f.step();
        expect(calls).toHaveLength(n);
        off();
        vi.unstubAllGlobals();
      }),
      { seed: SEED, numRuns: 20 },
    );
  });
});
