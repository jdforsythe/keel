// @vitest-environment happy-dom
// @vitest-environment-options {"url": "https://keel.test/"}
// A pick's cookie (k.schemes Choice) on a page served over `https:` carries `Secure`.
import { createCtx } from "@keel/ctx";
import { scope } from "@keel/reactive";
import { rendered } from "@keel/runtime-dom/internal";
import { appearance } from "@keel/ui";
import { describe, expect, it } from "vitest";

const SEED = 1337;

describe("appearance cookies over https", () => {
  it("a pick written and removed over https carries `; Secure`", () => {
    expect(document.location.protocol).toBe("https:");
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
          expect(a.set({ scheme: "dark" })).toBe(true);
          expect(a.set({ scheme: "system" })).toBe(true);
        },
        { detached: true },
      );
      s.dispose();
    } finally {
      Reflect.deleteProperty(document, "cookie");
      document.documentElement.removeAttribute("data-k-scheme");
    }
    expect(written).toEqual([
      "keel-scheme=dark; Path=/; Max-Age=31536000; SameSite=Lax; Secure",
      "keel-scheme=; Path=/; Max-Age=0; Expires=Thu, 01 Jan 1970 00:00:00 GMT; SameSite=Lax; Secure",
    ]);
  });
});
