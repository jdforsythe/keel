/**
 * The platform's report of an error event no observer received (k.ctx Reports): `globalThis.reportError` with an
 * `Error` holding `message`, else one `console.error` line `keel.unexpected <message>`.
 */
export function platformReport(message: string): void {
  const reportError: unknown = Reflect.get(globalThis, "reportError");
  if (typeof reportError === "function") Reflect.apply(reportError, globalThis, [new Error(message)]);
  else console.error(`keel.unexpected ${message}`);
}
