// @vitest-environment happy-dom
// `out.frame(step)` (k.host-code Motion) through the `host` op, on stepped animation frames: the frame source and
// `performance.now` are stand-ins the test moves, so no real time passes. Seed 1337.
import { createCtx } from "@keel/ctx";
import { s } from "@keel/schema";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Boundary, If, mount } from "../src/index.ts";
import { element, host } from "../src/ops/index.ts";
import type { HostStart } from "../src/ops/index.ts";
import { SEED, rootSignal } from "./support.ts";

const opts = () => ({ ctx: createCtx({ mode: "sim", seed: SEED }) });
const P = s.object({ n: s.number() });
type V = { readonly n: number };

/** A stepped frame source: `step(ts)` runs the frames requested so far with timestamp `ts`; `clock.now` is performance.now. */
function frames() {
  let next = 1;
  const queue = new Map<number, (ts: number) => void>();
  const clock = { now: 1000 };
  vi.spyOn(performance, "now").mockImplementation(() => clock.now);
  vi.stubGlobal("requestAnimationFrame", (cb: (ts: number) => void): number => {
    queue.set(next, cb);
    return next++;
  });
  vi.stubGlobal("cancelAnimationFrame", (id: number): void => void queue.delete(id));
  return {
    clock,
    pending: (): number => queue.size,
    step: (ts: number): void => {
      // performance.now runs 5 ms past the frame's timestamp: `dt` is measured from the timestamp the frame gives.
      clock.now = ts + 5;
      const now = [...queue.values()];
      queue.clear();
      for (const cb of now) cb(ts);
    },
  };
}
const flush = async (): Promise<void> => {
  for (let i = 0; i < 10; i++) await Promise.resolve();
};
const roots: HTMLElement[] = [];
const root = (): HTMLElement => {
  const r = document.createElement("div");
  document.body.appendChild(r);
  roots.push(r);
  return r;
};
afterEach(() => {
  for (const r of roots.splice(0)) r.remove();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

/** Code whose `mount` starts `out.frame(step)` at once, and that keeps `out` for a later start. */
function looping(step: (dt: number) => unknown, atMount = true) {
  const outs: Parameters<HostStart<V, never>["start"]>[2][] = [];
  const code: HostStart<V, never> = {
    start(_el, _v, out) {
      outs.push(out);
      if (atMount) out.frame(step);
      return { update: () => undefined, dispose: () => undefined };
    },
  };
  return { outs, code };
}
const view = (code: HostStart<V, never>): Node =>
  element("div", (el) =>
    host(el, {
      id: "h.f",
      input: P,
      value: () => ({ n: 1 }),
      live: false,
      code: () => Promise.resolve(code),
      events: undefined,
      onEvent: undefined,
    }),
  );

describe("host op: out.frame", () => {
  it("runs `step` in the frame `mount` runs in, then once a frame with `dt` the milliseconds since the last call", async () => {
    const f = frames();
    const dts: number[] = [];
    const { code } = looping((dt) => void dts.push(dt));
    mount(() => view(code), root(), opts());
    await flush();
    f.step(1004);
    expect(dts).toEqual([0]);
    f.step(1020);
    f.step(1053);
    expect(dts).toEqual([0, 11, 33]);
    expect(f.pending()).toBe(1);
  });

  it("asked for outside the host's frame, `step` waits for the next frame", async () => {
    const f = frames();
    const dts: number[] = [];
    const { outs, code } = looping((dt) => void dts.push(dt), false);
    mount(() => view(code), root(), opts());
    await flush();
    f.step(1000);
    f.clock.now = 1010;
    outs[0]?.frame((dt) => void dts.push(dt));
    expect(dts).toEqual([]);
    expect(f.pending()).toBe(1);
    f.step(1026);
    expect(dts).toEqual([16]);
  });

  it("a `step` that returns false asks for no further frame", async () => {
    const f = frames();
    let calls = 0;
    const { code } = looping(() => {
      calls++;
      return calls < 3;
    });
    mount(() => view(code), root(), opts());
    await flush();
    f.step(1000);
    f.step(1016);
    f.step(1032);
    expect(calls).toBe(3);
    expect(f.pending()).toBe(0);
    f.step(1048);
    expect(calls).toBe(3);
  });

  it("removing the element cancels the pending frame and runs `step` no more", async () => {
    const f = frames();
    let calls = 0;
    const on = rootSignal(true);
    const { code } = looping(() => {
      calls++;
    });
    mount(
      () =>
        If({
          get when() {
            return on.get();
          },
          children: () => view(code),
        }),
      root(),
      opts(),
    );
    await flush();
    f.step(1000);
    f.step(1016);
    expect(calls).toBe(2);
    expect(f.pending()).toBe(1);
    on.set(false);
    expect(f.pending()).toBe(0);
    f.step(1032);
    expect(calls).toBe(2);
  });

  it("a `step` that throws reaches the Boundary with `data.at` the host's id, and asks for no further frame", async () => {
    const f = frames();
    const fell: unknown[] = [];
    const { code } = looping((dt) => {
      if (dt > 0) throw new Error("step broke");
    });
    mount(
      () =>
        Boundary({
          children: () => view(code),
          fallback: (e) => {
            fell.push(e);
            return document.createElement("p");
          },
        }),
      root(),
      opts(),
    );
    await flush();
    f.step(1000);
    expect(fell).toEqual([]);
    f.step(1016);
    expect(fell).toMatchObject([{ code: "keel.unexpected", data: { at: "h.f" } }]);
    expect(f.pending()).toBe(0);
  });
});
