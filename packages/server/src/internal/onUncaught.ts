import { createHmac, randomBytes } from "node:crypto";
import { appFrames } from "./appFrames.ts";
import { diagLine } from "./diagLine.ts";
import { envValue } from "./envValue.ts";
import { scrubbedDiag } from "./scrubbedDiag.ts";
import { serving } from "./serving.ts";
import { thrownForm } from "./thrownForm.ts";
import { thrownText } from "./thrownText.ts";

let installed = false;
/** Where the process keeps the removal of the installed listeners, so a later copy of this module finds it. */
const REMOVE = Symbol.for("keel.server.onUncaught.remove");

/**
 * Installs, once per process, the `uncaughtException` and `unhandledRejection` listeners of a served process (k.deploy
 * Process): each writes one E1577 `diag`, `uncaught <exception|rejection> in work of route <id>: ` then the thrown
 * value's form (`thrownForm`, k.serverlog Thrown values, fingerprinted under `KEEL_SECRET`, else a key drawn at install),
 * `<id>` the route of the request whose async context the failing work ran in (`serving`), else `-`, with the error's
 * app `frames` read against `artifacts`; while `full()` holds (`keel dev`, or production before the
 * instant `KEEL_LOG_THROWN` names) the thrown text (`thrownText`) follows in that record, scrubbed of
 * that request's values and cut (k.serverlog). Then it calls `then` with the kind. The production entry (`start`) and
 * the `keel dev` module call it; `createApp` never does.
 *
 * `keel dev` can evaluate the server graph again in one process (a dev server restart, a linked package's edit): that
 * copy of this module removes the listeners of the copy before it and installs its own, which read its own `serving`,
 * so an uncaught error still writes one record, with the route of its request.
 */
export function onUncaught(
  log: { readonly format: "compact" | "json"; readonly write: (line: string) => void },
  artifacts: string,
  full: () => boolean,
  then: (kind: "exception" | "rejection") => void,
): void {
  if (installed) return;
  installed = true;
  const earlier: unknown = Reflect.get(globalThis, REMOVE);
  if (typeof earlier === "function") earlier();
  const frames = appFrames(artifacts, () => undefined);
  const secret = envValue("KEEL_SECRET");
  const key = secret !== undefined && secret !== "" ? secret : randomBytes(32);
  const fingerprint = (input: string): string => createHmac("sha256", key).update(input).digest("hex").slice(0, 8);
  // Neither listener throws, whatever the reason is (a `stack` getter that throws, a Proxy, a revoked one): a reason
  // it cannot read gives `frames` `[]`, and `then` still hears it (a rejection is still counted).
  const framesOf = (e: unknown): readonly string[] => {
    try {
      return frames(e);
    } catch {
      return [];
    }
  };
  const readable = (read: () => string): string => {
    try {
      return read();
    } catch {
      return "";
    }
  };
  const listen = (kind: "exception" | "rejection") => (e: unknown) => {
    try {
      const rq = serving.getStore();
      const lead = `uncaught ${kind} in work of route ${rq?.route ?? "-"}: `;
      const at = framesOf(e);
      const form = readable(() => {
        const { head, site, tail } = thrownForm(e, at, fingerprint);
        return head + site + tail;
      });
      const message = full() ? `${lead}${form} ${readable(() => thrownText(e))}` : lead + form;
      const d = { code: "E1577", lead, message, frames: at };
      log.write(diagLine(log.format, scrubbedDiag(d, rq ?? { pii: new Set(), secrets: new Set() })));
    } catch {
      // The log itself failed, or the reason could not be read: a listener that threw here would turn the error
      // into an uncaught exception.
    } finally {
      then(kind);
    }
  };
  const [exception, rejection] = [listen("exception"), listen("rejection")];
  process.on("uncaughtException", exception);
  process.on("unhandledRejection", rejection);
  Reflect.set(globalThis, REMOVE, (): void => {
    process.off("uncaughtException", exception);
    process.off("unhandledRejection", rejection);
  });
}
