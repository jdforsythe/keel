/**
 * The platform's report of an error event no observer taking errors received (k.ctx Reports): on a client ctx
 * `globalThis.reportError` with an `Error` holding `message` where it is a function; otherwise, and on any other ctx
 * (a bare `createCtx`'s, a sim ctx, a server's), one `console.error` line `keel.unexpected <message>`.
 */
export function platformReport(message: string, client: boolean): void {
  const reportError: unknown = Reflect.get(globalThis, "reportError");
  if (client && typeof reportError === "function") Reflect.apply(reportError, globalThis, [new Error(message)]);
  else console.error(`keel.unexpected ${message}`);
}
