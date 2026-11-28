/** The error code of `value` when it is a failed `Result` (`{ ok: false, error: { code } }`, k.schema), else undefined. */
export function failedCode(value: unknown): string | undefined {
  if (typeof value !== "object" || value === null || Reflect.get(value, "ok") !== false) return undefined;
  const error: unknown = Reflect.get(value, "error");
  if (typeof error !== "object" || error === null) return undefined;
  const code: unknown = Reflect.get(error, "code");
  return typeof code === "string" ? code : undefined;
}
