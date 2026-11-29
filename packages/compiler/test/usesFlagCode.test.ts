// k.compiler Build: a build serves the `USES_*` flag modules of `@keel/ui` and `@keel/router` from the app's style usages
// and tokens, `true` only when the app uses what the flag names, so an app that writes no break prop, `media`, `Box scheme`
// or motion prop, and whose tokens hold no `view` token, ships none of their code.
import path from "node:path";
import { describe, expect, it } from "vitest";
import { usesFlagCode } from "../src/internal/usesFlagCode.ts";

const ui = path.resolve(import.meta.dirname, "../../ui");
const router = path.resolve(import.meta.dirname, "../../router");
const flag = (name: string, ext = "ts"): string => path.join(ui, "src", "internal", `USES_${name}.${ext}`);
const routerFlag = (name: string): string => path.join(router, "src", "internal", `USES_${name}.ts`);
const code = (name: string, used: boolean): string => `export const USES_${name} = ${used};\n`;

describe("usesFlagCode", () => {
  it("is false for each flag when no usage writes it", () => {
    const usages = [{ props: { p: "2" } }, { props: {}, look: "card" }];
    for (const n of ["BREAKS", "MEDIA", "SCHEME", "MOTION", "ENTER_EXIT", "VIEW"])
      expect(usesFlagCode(flag(n), usages, { looks: { card: { bg: "surface" } } })).toBe(code(n, false));
    for (const n of ["ENTER_EXIT", "VIEW"]) expect(usesFlagCode(routerFlag(n), usages)).toBe(code(n, false));
  });

  it("serves the motion flags from the motion props a usage writes, the looks and `base` sets, and `view`", () => {
    const enter = [{ props: { enter: { name: "rise", duration: "fast", ease: "out" } } }];
    const transition = [{ props: { transition: { props: ["bg"], duration: "fast", ease: "out" } } }];
    expect(usesFlagCode(flag("MOTION"), transition)).toBe(code("MOTION", true));
    expect(usesFlagCode(flag("ENTER_EXIT"), transition)).toBe(code("ENTER_EXIT", false));
    expect(usesFlagCode(flag("ENTER_EXIT"), enter)).toBe(code("ENTER_EXIT", true));
    expect(usesFlagCode(routerFlag("ENTER_EXIT"), enter)).toBe(code("ENTER_EXIT", true));
    const looks = { looks: { pop: { exit: { name: "fade", duration: "fast", ease: "out" } } } };
    expect(usesFlagCode(flag("ENTER_EXIT"), [], looks)).toBe(code("ENTER_EXIT", true));
    expect(usesFlagCode(flag("MOTION"), [], looks)).toBe(code("MOTION", true));
    expect(usesFlagCode(flag("MOTION"), [], { baseMotion: true })).toBe(code("MOTION", true));
    expect(usesFlagCode(flag("ENTER_EXIT"), [], { baseMotion: true })).toBe(code("ENTER_EXIT", false));
    expect(usesFlagCode(flag("VIEW"), enter)).toBe(code("VIEW", false));
    expect(usesFlagCode(flag("VIEW"), [], { view: true })).toBe(code("VIEW", true));
    expect(usesFlagCode(routerFlag("VIEW"), [], { view: true })).toBe(code("VIEW", true));
  });

  it("is true for the flag a usage writes, and only that one", () => {
    expect(usesFlagCode(flag("BREAKS"), [{ props: { breakInside: "avoid" }, breakpoint: "print" }])).toBe(
      "export const USES_BREAKS = true;\n",
    );
    expect(usesFlagCode(flag("MEDIA"), [{ props: { media: "print" } }])).toBe("export const USES_MEDIA = true;\n");
    expect(usesFlagCode(flag("SCHEME"), [{ props: { scheme: "dark" } }])).toBe("export const USES_SCHEME = true;\n");
    expect(usesFlagCode(flag("SCHEME"), [{ props: { media: "print" } }])).toBe("export const USES_SCHEME = false;\n");
  });

  it("serves no other module: another file, a query, a flag another package has, a package with no flags", () => {
    expect(usesFlagCode(routerFlag("MEDIA"), [])).toBeNull();
    expect(usesFlagCode(path.join(ui, "src", "internal", "styleProps.ts"), [])).toBeNull();
    expect(usesFlagCode(`${flag("MEDIA")}?v=1`, [])).toBe("export const USES_MEDIA = false;\n");
    const other = path.resolve(import.meta.dirname, "..", "src", "internal", "USES_MEDIA.ts");
    expect(usesFlagCode(other, [])).toBeNull();
    expect(usesFlagCode(path.join(ui, "dist", "src", "internal", "USES_MEDIA.js"), [])).toBe(
      "export const USES_MEDIA = false;\n",
    );
  });
});
