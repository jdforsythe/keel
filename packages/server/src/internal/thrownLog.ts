import { TASK_WHERE_NO_PAGE } from "@keel/reactive/internal";
import type { Diag } from "./Diag.ts";
import type { ThrownRecords } from "./ThrownRecords.ts";
import { attempted } from "./attempted.ts";
import { thrownForm } from "./thrownForm.ts";
import { thrownText } from "./thrownText.ts";

/**
 * The `ThrownRecords` of a process or an app (k.serverlog Thrown values): the first `diag` is `lead` and the value's
 * form (`thrownForm`) with its `frames`, all but the form's site kept past a scrub cap (`lead`, `tail`), fingerprinted by `fingerprint`; while `full()` holds, a second follows whose
 * message is `lead` and the value's text (`thrownText`), which the caller scrubs (`scrubbedDiag`) and `diagLine` cuts.
 */
export function thrownLog(fingerprint: (input: string) => string, full: () => boolean): ThrownRecords {
  return (code, lead, thrown, frames) => {
    // The kernel's own E1209 refusal is its record, its fixed text whole (k.task Where it runs): it holds no value. The
    // test reads the value inside `attempted`, since `instanceof` and a property read run a hostile value's traps.
    const refusal = attempted(
      () => thrown instanceof Error && Reflect.get(thrown, "code") === "E1209" && thrown.message === TASK_WHERE_NO_PAGE,
    );
    if (refusal.ok && refusal.value) return [{ code, lead, message: `${lead}E1209 ${TASK_WHERE_NO_PAGE}` }];
    const { head, site, tail } = thrownForm(thrown, frames, fingerprint);
    const first: Diag = { code, lead: lead + head, message: lead + head + site + tail, tail, frames };
    return full() ? [first, { code, lead, message: lead + thrownText(thrown) }] : [first];
  };
}
