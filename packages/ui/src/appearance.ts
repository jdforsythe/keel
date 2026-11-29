import type { Ctx } from "@keel/ctx";
import { appearanceOf } from "./internal/appearanceOf.ts";
import type { Appearance } from "./types/Appearance.ts";

/** A year, a pick's cookie lifetime. */
const YEAR = 31536000;
const THEME_NAME = /^[a-z][A-Za-z0-9]{0,23}$/;
/**
 * A date long past, on the removal of `keel-motion` (k.motion Choice): with `Max-Age=0` it expires the cookie in every
 * browser and in happy-dom, which keeps one on `Max-Age=0` alone. `keel-scheme` and `keel-theme` are removed in the
 * form k.schemes Choice gives.
 */
const EXPIRED = "; Expires=Thu, 01 Jan 1970 00:00:00 GMT";

/** Write one cookie of a pick (k.schemes Choice): `<name>=<value>` for a year, or expired; it holds no identifier. */
const cookie = (doc: Document, name: string, value: string | undefined): void => {
  const secure = doc.location?.protocol === "https:" ? "; Secure" : "";
  doc.cookie =
    value === undefined
      ? `${name}=; Path=/; Max-Age=0${name === "keel-motion" ? EXPIRED : ""}; SameSite=Lax${secure}`
      : `${name}=${value}; Path=/; Max-Age=${YEAR}; SameSite=Lax${secure}`;
};

/**
 * The person's pick of scheme, theme and motion for `ctx` (k.schemes Choice), the one way app code, `SchemeSelect` and
 * `ThemeSelect` read and set it. `scheme()` is `<html>`'s `data-k-scheme` (`light`, `dark`) else `system`; `theme()`
 * is its `data-k-theme` when that names a `choice` theme the ctx knows, else `default`; both are reactive reads. `set`
 * writes the attributes and the `keel-scheme` and `keel-theme` cookies as a pick does (`system` and `default` remove
 * them) and returns `true`, or `false` with no change for a theme it does not know or with no document. It knows the
 * `choice` themes of its deployable's tokens or, under a sim ctx, of the harness render given that ctx, whose document
 * it uses; on a server it reads the document the request renders, whose attributes come from its cookies.
 * `motion()` is `reduce` while `<html>` has `data-k-motion="reduce"`, else `system`; `reduced()` is also true while
 * the platform prefers reduced motion, and is false under a sim ctx until `set`. `set({ motion })` writes
 * `data-k-motion` and the `keel-motion` cookie (`system` removes both); a motion pick alone under a sim ctx with no
 * harness render acts on the realm's document, or with none is held by the ctx (k.motion Choice).
 */
export function appearance(ctx: Ctx): Appearance {
  const scheme = (): "system" | "light" | "dark" => {
    const a = appearanceOf(ctx);
    a.version.get();
    const v = a.document?.documentElement.getAttribute("data-k-scheme");
    return v === "light" || v === "dark" ? v : "system";
  };
  const theme = (): string => {
    const a = appearanceOf(ctx);
    a.version.get();
    const v = a.document?.documentElement.getAttribute("data-k-theme");
    return v !== null && v !== undefined && a.themes.includes(v) ? v : "default";
  };
  const motion = (): "system" | "reduce" => {
    const a = appearanceOf(ctx);
    a.version.get();
    const doc = a.motionDocument;
    if (doc === undefined) return a.motion.get();
    return doc.documentElement.getAttribute("data-k-motion") === "reduce" ? "reduce" : "system";
  };
  const reduced = (): boolean => motion() === "reduce" || appearanceOf(ctx).platform.get();
  const set: Appearance["set"] = (pick) => {
    const a = appearanceOf(ctx);
    const m = pick.motion;
    if (m !== undefined && m !== "system" && m !== "reduce") return false;
    const only = pick.scheme === undefined && pick.theme === undefined;
    const doc = a.document ?? (only ? a.motionDocument : undefined);
    if (doc === undefined) {
      if (!only || m === undefined) return false;
      a.motion.set(m);
      a.version.set(a.version.get() + 1);
      return true;
    }
    const t = pick.theme;
    if (t !== undefined && t !== "default" && !(THEME_NAME.test(t) && a.themes.includes(t))) return false;
    const s = pick.scheme;
    if (s !== undefined && s !== "system" && s !== "light" && s !== "dark") return false;
    const html = doc.documentElement;
    if (s === "light" || s === "dark") {
      html.setAttribute("data-k-scheme", s);
      cookie(doc, "keel-scheme", s);
    } else if (s === "system") {
      html.removeAttribute("data-k-scheme");
      cookie(doc, "keel-scheme", undefined);
    }
    if (t !== undefined && t !== "default") {
      html.setAttribute("data-k-theme", t);
      cookie(doc, "keel-theme", t);
    } else if (t === "default") {
      html.removeAttribute("data-k-theme");
      cookie(doc, "keel-theme", undefined);
    }
    if (m === "reduce") {
      html.setAttribute("data-k-motion", "reduce");
      cookie(doc, "keel-motion", "reduce");
    } else if (m === "system") {
      html.removeAttribute("data-k-motion");
      cookie(doc, "keel-motion", undefined);
    }
    if (m !== undefined) a.motion.set(m);
    a.version.set(a.version.get() + 1);
    return true;
  };
  return { scheme, theme, motion, reduced, set };
}
