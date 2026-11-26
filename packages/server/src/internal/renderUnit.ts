import type { Ctx } from "@keel/ctx";
import { serverRender } from "@keel/reactive/internal";
import { mount } from "@keel/runtime-dom";
import { made, serverMode } from "@keel/runtime-dom/internal";
import { attempted } from "./attempted.ts";
import { rawThrown } from "./rawThrown.ts";

/**
 * Run one route component as a render unit (k.runtime): compiled ops (`text`, `on`, `cond`, ...) need a mount
 * or resume context, so the call runs inside a `mount` on a detached host, whose root Boundary reports binding
 * errors through `onError`, on `ctx`. The component's return value (a Node, a string, anything) is returned untouched
 * and never inserted. Called in the request scope, the mount's scope is a child of it: stores the component
 * creates stay live for `#k-state`, and everything is disposed with the request. Units never nest (the caller
 * renders child levels first). A throw from the component or a binding is rethrown as `keel.unexpected`, the
 * component's own thrown value kept by it in `rawThrown`. The
 * runtime renders in its server mode (a task made there does not run), writing the regions `resume` claims (k.resume Regions), and checks that each
 * element its ops place was made after the op started: `seen.eager` is set when one was not (E1257, k.claim Server);
 * `seen.nothing` is set when a text binding rendered nothing (E1406, k.place).
 */
export function renderUnit(
  fn: () => unknown,
  ctx: Ctx,
  seen: { eager: boolean; nothing: boolean } = { eager: false, nothing: false },
): unknown {
  const host = document.createElement("div");
  const out: { value: unknown; error: { e: unknown } | null } = { value: undefined, error: null };
  const raw: { thrown: unknown; held: boolean } = { thrown: undefined, held: false };
  serverMode.on = true;
  serverRender.on = true;
  serverMode.nothing = false;
  made.on = true;
  made.from = made.seq;
  made.eager = false;
  try {
    mount(
      () => {
        const r = attempted(() => {
          try {
            return fn();
          } catch (thrown) {
            raw.thrown = thrown;
            raw.held = true;
            throw thrown;
          }
        });
        if (r.ok) out.value = r.value;
        else out.error = { e: r.error };
        return host.ownerDocument.createComment("");
      },
      host,
      {
        ctx,
        onError: (e) => {
          out.error ??= { e };
        },
      },
    );
  } finally {
    serverMode.on = false;
    serverRender.on = false;
    made.on = false;
    if (made.eager) seen.eager = true;
    if (serverMode.nothing) seen.nothing = true;
  }
  if (out.error !== null) {
    const e = out.error.e;
    if (raw.held && typeof e === "object" && e !== null) rawThrown.set(e, raw.thrown);
    throw e;
  }
  return out.value;
}
