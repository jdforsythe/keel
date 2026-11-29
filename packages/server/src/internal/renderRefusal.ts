import { E1255 } from "@keel/runtime-dom/internal";
import { attempted } from "./attempted.ts";

/**
 * A render throw that is the kernel's own coded refusal, logged as itself with its code (k.server Log): E1255 (a
 * second `children` call) and E1259 (page work with no element, k.runtime Page work); any other value is none, a
 * value whose `instanceof` or `message` read throws (a hostile Proxy) among them.
 */
export function renderRefusal(thrown: unknown): { readonly code: string; readonly message: string } | undefined {
  const read = attempted(() => (thrown instanceof Error ? thrown.message : undefined));
  const message = read.ok ? read.value : undefined;
  if (message === undefined) return undefined;
  if (message === E1255) return { code: "E1255", message: E1255.slice(6) };
  const m = /^E1259 (.*)$/s.exec(message);
  return m === null ? undefined : { code: "E1259", message: m[1] ?? "" };
}
