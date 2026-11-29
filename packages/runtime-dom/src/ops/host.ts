import { report as tell } from "@keel/ctx/internal";
import { computed, scope, owner as scopeOwner, task } from "@keel/reactive";
import type { Scope } from "@keel/reactive";
import { kernelEffect as effect } from "@keel/reactive/internal";
import type { HostEntry } from "../internal/HostEntry.ts";
import { InvalidThrow } from "../internal/InvalidThrow.ts";
import { current } from "../internal/current.ts";
import { cx } from "../internal/cx.ts";
import { guard } from "../internal/guard.ts";
import { harnessed } from "../internal/harnessed.ts";
import { hosts } from "../internal/hosts.ts";
import { invalidOf } from "../internal/invalidOf.ts";
import { report } from "../internal/report.ts";
import { serverMode } from "../internal/serverMode.ts";
import { toCaught } from "../internal/toCaught.ts";
import { writesOf } from "../internal/writesOf.ts";
import type { HostDef } from "../types/HostDef.ts";
import type { HostStart } from "../types/HostStart.ts";
import type { InvalidValueError } from "../types/InvalidValueError.ts";

type Running<I> = ReturnType<HostStart<I, unknown>["start"]>;

/**
 * The host element's lifecycle (k.host-element, k.host-code) for `el`, a `Host`'s `div`, called while it renders.
 * The server runs nothing. Resume never claims `el`'s children. In a harness (its ctx marked) `code` never runs and
 * the element is registered for `find` and `fire`. Otherwise `code()` resolves, then `mount` runs in the next
 * animation frame with the current value; a change of a `live` value requests a frame when none is pending, and the
 * frame calls `update` unless the latest value `Object.is` the one last given. Under `mode: 'dev'` and in a harness
 * `input` parses each value first: a failure is `schema.invalid` to the nearest Boundary, and no `mount` or `update`
 * runs with it. Each `emit` is parsed by `events`, reported to the ctx as a `fire` of `type: 'emit'`, then given to
 * `onEvent` as a handler. Disposing the scope cancels a pending frame, calls `dispose` once (its throw reported to
 * the ctx and dropped), then aborts the code's `signal`. Every other throw goes to the Boundary with `data.at` the id.
 * `out.task(work)` starts a task (k.host-work) in a scope the element's scope owns, from any callback: `work` gets the
 * code's `signal`, and its rejection or failed `Result` goes to the Boundary with `data.at` the id, or with no Boundary
 * to the ctx; after `dispose`, and under a root with no ctx (`mount` and `resume` always give one), it calls nothing.
 */
export function host<I, E>(el: HTMLElement, def: HostDef<I, E>): void {
  if (serverMode.on) return;
  const region = cx.claim?.region;
  if (region) region.pos = region.nodes.length;
  const owner = current("host");
  const { id, input, events } = def;
  const ctx = owner.root.ctx;
  const test = ctx !== undefined && harnessed().has(ctx);
  const parse = test || owner.root.dev;

  const emit = (detail: unknown): InvalidValueError | null => {
    if (events === undefined) return invalidOf(id, `${id} has no events schema`);
    const r = events.parse(detail);
    if (!r.ok) return invalidOf(id, r.error);
    tell(ctx, { kind: "fire", id, event: { type: "emit", detail: events.encode(r.value) } });
    guard(owner, id, () => def.onEvent?.(r.value));
    return null;
  };
  /** The value if it may reach the code: parsed first under `dev` and in a harness. */
  const checked = (
    v: I,
  ): { readonly ok: true; readonly v: I } | { readonly ok: false; readonly error: InvalidValueError } => {
    if (!parse) return { ok: true, v };
    const r = input.parse(v);
    return r.ok ? { ok: true, v } : { ok: false, error: invalidOf(id, r.error) };
  };

  let latest: I;
  let ready = false;
  let gone = false;
  let code: HostStart<I, E> | null = null;
  let running: Running<I> | null = null;
  let given: I;
  let frame: number | null = null;
  const signal = new AbortController();
  // The scope the element renders in: a listener runs with none, so `out.task` re-enters this one.
  const home = scopeOwner();
  let works: Scope | undefined;
  const start = (work: (signal: AbortSignal) => Promise<unknown>): void => {
    if (gone || home === undefined || ctx === undefined) return;
    home.run(() => {
      // One scope for the code's tasks: its `onError` gives a failure to the Boundary as a throw from `mount` goes.
      works ??= scope(() => undefined, { onError: (error) => report(owner, error, id) });
    });
    works?.run(() => task(ctx, () => work(signal.signal)));
  };

  /** Steps `out.frame` asked for while the host's own frame runs: they run in that frame, after `mount` or `update`. */
  let inFrame: (() => void)[] | null = null;
  /**
   * `out.frame(step)` (k.host-code Motion): `step(dt)` once per animation frame, the one `mount` or `update` runs in
   * first, until it returns `false` or `signal` aborts; `dt` is the milliseconds since the last call.
   */
  const loop = (step: (dt: number) => unknown): void => {
    let last = performance.now();
    const run = (ts?: number): void => {
      if (gone || signal.signal.aborted) return;
      const now = typeof ts === "number" ? ts : performance.now();
      const dt = now - last;
      last = now;
      try {
        if (step(dt) !== false) next();
      } catch (error) {
        report(owner, error, id);
      }
    };
    const next = (): void => {
      if (gone || signal.signal.aborted) return;
      const handle = requestAnimationFrame((ts?: number) => {
        signal.signal.removeEventListener("abort", cancel);
        run(ts);
      });
      const cancel = (): void => cancelAnimationFrame(handle);
      signal.signal.addEventListener("abort", cancel, { once: true });
    };
    if (inFrame === null) next();
    else inFrame.push(() => run());
  };
  const tick = (): void => {
    frame = null;
    if (gone || code === null || !ready) return;
    inFrame = [];
    try {
      if (running === null) {
        given = latest;
        running = code.start(el, latest, {
          emit: (e) => {
            if (gone) return;
            const error = emit(e);
            if (error !== null) report(owner, new InvalidThrow(error), id);
          },
          task: start,
          signal: signal.signal,
          frame: (step) => loop(step),
        });
      } else if (!Object.is(latest, given)) {
        const prev = given;
        given = latest;
        running.update(latest, prev);
      }
    } catch (error) {
      report(owner, error, id);
    }
    const steps = inFrame;
    inFrame = null;
    for (const step of steps) step();
  };
  const request = (): void => {
    if (frame === null && code !== null && !gone) frame = requestAnimationFrame(tick);
  };

  if (def.live) {
    const value = computed(def.value);
    effect(
      () => {
        const ok = checked(value.get());
        if (owner.gone) return;
        if (!ok.ok) {
          report(owner, new InvalidThrow(ok.error), id);
          return;
        }
        latest = ok.v;
        ready = true;
        if (running !== null) request();
      },
      { writes: writesOf(owner) },
    );
  } else {
    const ok = checked(def.value());
    if (!ok.ok) throw new InvalidThrow(ok.error);
    latest = ok.v;
    ready = true;
  }

  if (test) {
    const entry: HostEntry = { value: () => input.encode(latest), emit };
    hosts.set(el, entry);
    return;
  }
  owner.cleanups.push(() => {
    gone = true;
    if (frame !== null) cancelAnimationFrame(frame);
    frame = null;
    const r = running;
    running = null;
    if (r !== null)
      try {
        r.dispose();
      } catch (error) {
        tell(ctx, { kind: "error", error: toCaught(error, id) });
      }
    signal.abort();
  });
  Promise.resolve()
    .then(() => def.code())
    .then(
      (c) => {
        if (gone || owner.gone) return;
        code = c;
        request();
      },
      (error: unknown) => report(owner, error, id),
    );
}
