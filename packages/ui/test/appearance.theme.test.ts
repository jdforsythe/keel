// @vitest-environment happy-dom
// `appearance(ctx).theme()` (k.schemes Choice) reads `data-k-theme` only when it names a `choice` theme the ctx knows.
import { createCtx } from "@keel/ctx";
import { scope } from "@keel/reactive";
import { rendered } from "@keel/runtime-dom/internal";
import { appearance } from "@keel/ui";
import { afterEach, describe, expect, it } from "vitest";

const SEED = 1337;
afterEach(() => {
  document.documentElement.removeAttribute("data-k-theme");
});

describe("appearance theme", () => {
  it("an attribute naming a theme the ctx does not know reads as `default`; a known one reads as itself", () => {
    const s = scope(
      () => {
        const ctx = createCtx({ mode: "sim", seed: SEED });
        rendered.set(ctx, { document, artifacts: { themes: ["slate"] } });
        const a = appearance(ctx);
        document.documentElement.setAttribute("data-k-theme", "forest");
        expect(a.theme()).toBe("default");
        document.documentElement.setAttribute("data-k-theme", "slate");
        expect(a.theme()).toBe("slate");
      },
      { detached: true },
    );
    s.dispose();
  });
});
