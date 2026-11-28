import type { Handler as KernelHandler } from "../types/Handler.ts";
import type { Owner } from "./Owner.ts";
import { failedCode } from "./failedCode.ts";
import { isPromiseLike } from "./isPromiseLike.ts";
import { report } from "./report.ts";

/**
 * Run a handler: a throw, a rejection of the promise it returns, or a failed `Result` it returns or resolves goes to
 * the nearest Boundary, the last as `keel.unexpected` with the error's code as its message (k.failures Results given
 * to callbacks).
 */
export function guard(owner: Owner, at: string, fn: KernelHandler): void {
  let out: unknown;
  try {
    out = fn();
  } catch (error) {
    report(owner, error, at);
    return;
  }
  if (isPromiseLike(out))
    Promise.resolve(out).then(
      (value: unknown) => failed(owner, at, value),
      (error: unknown) => report(owner, error, at),
    );
  else failed(owner, at, out);
}

function failed(owner: Owner, at: string, value: unknown): void {
  const code = failedCode(value);
  if (code !== undefined) report(owner, new Error(code), at);
}
