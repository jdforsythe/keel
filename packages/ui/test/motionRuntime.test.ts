// @vitest-environment happy-dom
// Motion at run time (k.motion Choice, k.aria Motion), beyond conformance. Seed 1337.
import { createCtx } from "@keel/ctx";
import { type Signal, scope, signal } from "@keel/reactive";
import { mount } from "@keel/runtime-dom";
import { rendered } from "@keel/runtime-dom/internal";
import { Box, appearance, frames } from "@keel/ui";
import { describe, expect, it } from "vitest";
import { testCtx } from "./testCtx.ts";

const SEED = 1337;

describe("appearance motion", () => {
  it("a pick with an unknown motion is refused with no change", () => {
    const a = appearance(createCtx({ mode: "sim", seed: SEED }));
    expect(Reflect.apply(a.set, undefined, [{ motion: "full" }])).toBe(false);
    expect(a.motion()).toBe("system");
  });

  it("each pick's cookie is removed the one way: Max-Age=0 with a past Expires, so none stays", () => {
    const written: string[] = [];
    const own = Object.getOwnPropertyDescriptor(Document.prototype, "cookie");
    Object.defineProperty(document, "cookie", {
      configurable: true,
      get: () => own?.get?.call(document),
      set: (v: string) => {
        written.push(v);
        own?.set?.call(document, v);
      },
    });
    try {
      const s = scope(
        () => {
          const ctx = createCtx({ mode: "sim", seed: SEED });
          rendered.set(ctx, { document, artifacts: { themes: [] } });
          const a = appearance(ctx);
          expect(a.set({ scheme: "dark", motion: "reduce" })).toBe(true);
          expect(a.set({ scheme: "system", motion: "system" })).toBe(true);
        },
        { detached: true },
      );
      s.dispose();
    } finally {
      Reflect.deleteProperty(document, "cookie");
    }
    for (const name of ["keel-scheme", "keel-motion"]) {
      expect(written).toContain(`${name}=; Path=/; Max-Age=0; Expires=Thu, 01 Jan 1970 00:00:00 GMT; SameSite=Lax`);
      expect(document.cookie.split("; ").filter((c) => c.startsWith(name))).toEqual([]);
    }
  });

  it("a removed pick leaves no cookie of its name, not even an empty one", () => {
    const s = scope(
      () => {
        const a = appearance(createCtx({ mode: "sim", seed: SEED }));
        expect(a.set({ motion: "reduce" })).toBe(true);
        expect(document.cookie).toContain("keel-motion=reduce");
        expect(a.set({ motion: "system" })).toBe(true);
      },
      { detached: true },
    );
    s.dispose();
    expect(document.cookie.split("; ").filter((c) => c.startsWith("keel-motion"))).toEqual([]);
    expect(document.documentElement.hasAttribute("data-k-motion")).toBe(false);
  });
});

describe("frames", () => {
  it("a throw in step goes to the scope's onError and ends the loop", async () => {
    const ctx = createCtx({ mode: "sim", seed: SEED });
    const errors: unknown[] = [];
    let calls = 0;
    const s = scope(
      () => {
        frames(ctx, () => {
          calls++;
          throw new Error("boom");
        });
      },
      { detached: true, onError: (e) => errors.push(e) },
    );
    ctx.clock.advance(64);
    await new Promise((r) => setTimeout(r, 0));
    expect(calls).toBe(1);
    expect(String(errors[0])).toContain("boom");
    s.dispose();
  });

  it("passes reduced to each step, as appearance(ctx).reduced() says", () => {
    const ctx = createCtx({ mode: "sim", seed: SEED });
    const seen: boolean[] = [];
    const s = scope(
      () => {
        frames(ctx, (_dt, reduced) => {
          seen.push(reduced);
        });
      },
      { detached: true },
    );
    ctx.clock.advance(16);
    expect(appearance(ctx).set({ motion: "reduce" })).toBe(true);
    ctx.clock.advance(16);
    s.dispose();
    appearance(ctx).set({ motion: "system" });
    expect(seen).toEqual([false, true]);
  });

  it("outside a scope is E1203", () => {
    const ctx = createCtx({ mode: "sim", seed: SEED });
    expect(() => frames(ctx, () => false)).toThrow(expect.objectContaining({ code: "E1203" }));
  });
});

describe("motion props on an element", () => {
  it("share writes data-k-share for a value of its form only, and paused adds k-paused while true", () => {
    const held: Signal<boolean>[] = [];
    const host = document.createElement("div");
    document.body.append(host);
    const dispose = mount(
      () => {
        const stopped = signal(true);
        held.push(stopped);
        return Box({
          id: "root",
          children: [
            Box({
              id: "a",
              share: "recipe.7",
              paused: stopped,
              animate: { name: "spin", duration: "fast", ease: "out" },
            }),
            Box({ id: "b", share: "Bad value" }),
          ],
        });
      },
      host,
      { ctx: testCtx },
    );
    const a = host.querySelector("#a");
    const b = host.querySelector("#b");
    expect(a?.getAttribute("data-k-share")).toBe("recipe.7");
    expect(b?.hasAttribute("data-k-share")).toBe(false);
    expect(a?.className.split(" ")).toContain("k-paused");
    held[0]?.set(false);
    expect(a?.className.split(" ")).not.toContain("k-paused");
    dispose();
    host.remove();
  });
});
