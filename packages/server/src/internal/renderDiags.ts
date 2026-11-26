import type { Diag } from "./Diag.ts";
import type { Req } from "./Req.ts";
import { scrubbedCause } from "./scrubbedCause.ts";
import { unexpectedOf } from "./unexpectedOf.ts";

/**
 * The log `diag` of each throw while the server rendered a route level (k.server Log): `keel.unexpected`
 * `render <id> threw: <text>`, the text scrubbed of the request's `.pii()` values and revealed secrets as a loader's
 * (`scrubbedCause`; its `lead` is what `scrubbedDiag` keeps past a scrub cap), with the throw's app `frames`. A thrown
 * kernel code (`E1255 ...`) gives none here: it keeps its own record.
 */
export function renderDiags(r: Req, throws: readonly { readonly route: string; readonly thrown: unknown }[]): Diag[] {
  return throws.flatMap(({ route, thrown }): Diag[] => {
    const cause = scrubbedCause(unexpectedOf(thrown), r.rq).data.cause;
    if (/E\d{4} /.test(cause)) return [];
    const lead = `render ${route} threw: `;
    return [{ code: "keel.unexpected", lead, message: lead + cause, frames: framesOf(r, thrown) }];
  });
}

/** The throw's app frames; a reader that throws on the value gives none. */
function framesOf(r: Req, thrown: unknown): readonly string[] {
  try {
    return r.sv.frames(thrown);
  } catch {
    return [];
  }
}
