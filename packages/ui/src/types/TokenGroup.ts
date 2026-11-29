import type { Tokens } from "./Tokens.ts";

/** One of the closed token group names that hold values (every group but the style sets `base` and `look`, `schemes`, `themes` and `view`). */
export type TokenGroup = Exclude<keyof Tokens, "base" | "look" | "schemes" | "themes" | "view">;
