/** The `code` of a file-system error (`EEXIST`, `ENOENT`), or `an error` for one without. */
export const codeOf = (e: unknown): string =>
  e instanceof Error && "code" in e && typeof e.code === "string" ? e.code : "an error";
