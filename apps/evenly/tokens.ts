import { brandTokens } from "@keel/ui/brand";
import { defineTokens } from "@keel/ui/tokens";

export const tokens = defineTokens({
  ...brandTokens,
  motion: { ...brandTokens.motion, quick: "160ms", base: { full: "240ms", reduced: "150ms" }, step: "40ms" },
  ease: { out: "cubic-bezier(0.2, 0, 0, 1)", in: "cubic-bezier(0.4, 0, 1, 1)" },
  opacity: { clear: "0" },
  shift: { down: "0 12px" },
  scale: { press: "0.97" },
  keyframes: {
    fade: { from: { opacity: "clear" } },
    fadeOut: { to: { opacity: "clear" } },
    rise: { from: { opacity: "clear", shift: "down" }, reduced: "fade" },
  },
  view: { page: { duration: "base", ease: "out", out: "fadeOut", in: "fade" } },
  base: {
    ...brandTokens.base,
    button: {
      ...brandTokens.base.button,
      transition: { props: ["bg", "scale"], duration: "quick", ease: "out" },
      states: { active: { scale: "press" } },
    },
  },
});
