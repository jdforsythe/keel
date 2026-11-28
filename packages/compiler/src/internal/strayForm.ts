import { createHash } from "node:crypto";

/**
 * A stray rejection's form in a `keel` command's E1577 record (k.process Stray rejections): the thrown value's class and a
 * fingerprint of its text, never the text. The same value thrown at the same site has the same form in every process
 * that evaluates it.
 */
export function strayForm(e: unknown): string {
  const name = e instanceof Error ? e.constructor.name || "Error" : "value";
  let text = "";
  try {
    text = e instanceof Error ? `${e.name}: ${e.message}` : String(e);
  } catch {
    text = "";
  }
  return `${name} #${createHash("sha256").update(text).digest("hex").slice(0, 8)}`;
}
