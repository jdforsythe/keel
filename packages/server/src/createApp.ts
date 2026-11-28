import { originOf } from "@keel/compiler/hosting/originOf";
import { INSPECT_PATH } from "@keel/compiler/inspect/INSPECT_PATH";
import { ENTRY_PATH } from "@keel/compiler/internal/entry/ENTRY_PATH";
import { STYLES_PATH } from "@keel/compiler/internal/entry/STYLES_PATH";
import { bindStd } from "@keel/compiler/std/bindStd";
import { onSupervised } from "@keel/ctx/internal";
import { scope } from "@keel/reactive";
import { TASK_WHERE_NO_PAGE, serverProcess } from "@keel/reactive/internal";
import { routeTable } from "@keel/router";
import { allowAt, compileRoutes, matchUrl } from "@keel/router/internal";
import { heldMap } from "@keel/schema/internal";
import { isolate } from "@keel/store";
import { Hono } from "hono";
import { CSP_PATH } from "./internal/CSP_PATH.ts";
import { DEFAULT_MAX_BODY } from "./internal/DEFAULT_MAX_BODY.ts";
import { DEFAULT_MAX_STREAMS } from "./internal/DEFAULT_MAX_STREAMS.ts";
import type { Served } from "./internal/Served.ts";
import { appFrames } from "./internal/appFrames.ts";
import { attempted } from "./internal/attempted.ts";
import { bearerOf } from "./internal/bearerOf.ts";
import { bindModules } from "./internal/bindModules.ts";
import { callerOf } from "./internal/callerOf.ts";
import { callerSigner } from "./internal/callerSigner.ts";
import { chainClash } from "./internal/chainClash.ts";
import { codedError } from "./internal/codedError.ts";
import { crashed } from "./internal/crashed.ts";
import { cspReport } from "./internal/cspReport.ts";
import { declaredTopology } from "./internal/declaredTopology.ts";
import { denied } from "./internal/denied.ts";
import { diagLine } from "./internal/diagLine.ts";
import { installServerDom } from "./internal/dom/installServerDom.ts";
import { envValue } from "./internal/envValue.ts";
import { fingerprintOf } from "./internal/fingerprintOf.ts";
import { forward } from "./internal/forward.ts";
import { handle } from "./internal/handle.ts";
import { inspectAllowed } from "./internal/inspectAllowed.ts";
import { inspectResponse } from "./internal/inspectResponse.ts";
import { keepRunning } from "./internal/keepRunning.ts";
import { loadAssets } from "./internal/loadAssets.ts";
import { loadStd } from "./internal/loadStd.ts";
import { localAllowed } from "./internal/localAllowed.ts";
import { logThrownUntil } from "./internal/logThrownUntil.ts";
import { logUnwritable } from "./internal/logUnwritable.ts";
import { nodeEnv } from "./internal/nodeEnv.ts";
import { noteRequestSecrets } from "./internal/noteRequestSecrets.ts";
import { ownFrame } from "./internal/ownFrame.ts";
import { peerOf } from "./internal/peerOf.ts";
import { peerPaths } from "./internal/peerPaths.ts";
import { readSchemes } from "./internal/readSchemes.ts";
import { redacted } from "./internal/redacted.ts";
import { refuseModuleWrites } from "./internal/refuseModuleWrites.ts";
import { remoteOf } from "./internal/remoteOf.ts";
import { reportSource } from "./internal/reportSource.ts";
import { reqLine } from "./internal/reqLine.ts";
import { requestSecrets } from "./internal/requestSecrets.ts";
import { scrubbedCause } from "./internal/scrubbedCause.ts";
import { scrubbedDiag } from "./internal/scrubbedDiag.ts";
import { secretSegments } from "./internal/secretSegments.ts";
import { secured } from "./internal/secured.ts";
import { selectDeployable } from "./internal/selectDeployable.ts";
import { serving } from "./internal/serving.ts";
import { slotSince } from "./internal/slotSince.ts";
import { tallyOf } from "./internal/tallyOf.ts";
import { targetOf } from "./internal/targetOf.ts";
import { thrownLog } from "./internal/thrownLog.ts";
import { unexpected } from "./internal/unexpected.ts";
import { withCors } from "./internal/withCors.ts";
import type { AppOptions } from "./types/AppOptions.ts";
import type { ServerApp } from "./types/ServerApp.ts";

/**
 * Build one deployable of `topology` over Hono (k.server; generated server entry and `keel dev` only).
 * `routes` is the deployable's route table (k.routes; none: an empty one).
 * Rejects with an Error whose message starts with E1552 (the served deployable names a module no route belongs to,
 * or a module is in two deployables) or E1553 (a `static` deployable has a route with params or actions) or E1511 (a `client` or
 * `static` deployable serves an API route, k.api) or E1550 (two different `stores` factories the loaders of one route
 * chain name create one store id, each factory run once on a sim ctx: `chainClash`).
 * Each request follows the k.server Request flow and writes one `req` record (after any `diag`) to `log`.
 * Each request runs in its own isolated scope (k.store `isolate`): stores created in it register in its own registry,
 * appear in `#k-state` and are disposed after the response; while it runs, through every `await`, a `tx` on a module-registry
 * store throws E1256 (k.resume Stores). It also runs in its own `requestSecrets` set: each `Secret`
 * made or revealed while it runs (its input, `bearer`, a parse after an `await`) joins it (`noteRequestSecrets`), and its `diag`
 * records and its `req` path hold `[secret]` in each one's place, as each of its `.pii()` values is `[pii]` there;
 * each runner's `run` enters its own set (`keepRunning`) and its rejection's record is scrubbed with it. Past a scrub
 * cap a `diag` keeps the server's own prefix (`loader <id> threw: `) and is one mark after it (`scrubbedDiag`). `mode` defaults to `production`.
 * With no DOM global (plain Node) it installs the DOM-free server tree (`installServerDom`) so components that build
 * DOM render documents. A JSON or FormData action body over `maxBodyBytes` (default 1 MiB) gets 413 `keel.payloadTooLarge`.
 * In `dev` mode `GET /__keel/inspect` returns the inspect document (k.inspect) before the route table and before
 * any request scope (its `graph` holds the app's scopes only; inspector section E1057s go to `log`), to a loopback
 * or listed host and an absent (GET only), same, or listed (`inspect.origins`) `Origin` only; others, and any other
 * method without an allowed `Origin`, get 403 `keel.denied`.
 * Each request has a caller (a caller cookie signed under `secret`, else one minted and set HttpOnly/SameSite=Lax on
 * a write, else `""`; `__Host-keel-caller` and Secure when `secure`, else when the request is https by URL or
 * `x-forwarded-proto`) and its own
 * instance of each `stores` factory its loaders and action name, restored from and saved to `ctx.storage` through the
 * deployable's in-process copy (k.server Server state).
 * In production, `assets` (the deployable's `keel build` output) is read once here: documents load its built entry and
 * its files are served nosniff, immutable only when the manifest names them hashed, never through a symlink out of
 * `assets/`; a missing or entry-less manifest rejects with E1555 (k.server Build).
 * `KEEL_LOG_THROWN` and `KEEL_SECRET` are read from the environment first, on the ctx clock's reading then: a thrown
 * value's records (`thrownLog`, k.serverlog Thrown values) hold its class, code, fingerprint (under `KEEL_SECRET`,
 * else a key drawn here), site and causes, and its text only in a second record, under `mode: 'dev'` or while the
 * clock reads before the `KEEL_LOG_THROWN` instant; a value that is no ISO 8601 instant at most 24 hours ahead rejects
 * with E1596, naming no part of it.
 * A production `createApp` without `assets` also rejects with E1555 unless `NODE_ENV` (trimmed, any case) is
 * `development` or `test`; unset counts as production. Without a build its island documents would load
 * `/@keel/entry.ts`, whose bare `@keel/*` imports only Vite resolves. Whether a page has islands is known only when it
 * renders, so this holds for every deployable. Dev mode, and tests (vitest sets `NODE_ENV=test`), keep serving it:
 * a document scripts `/@keel/entry.ts?d=<deployable>`, the resume entry of `deployable`'s islands (none given:
 * `/@keel/entry.ts`).
 * A `secret` under 32 bytes (UTF-8) rejects with E1556; under that same production gate, no `secret` writes one W1556
 * `diag` to `log` at startup, since each instance then signs callers with its own random key,
 * and no `secure` writes one W1557: https is then the request's URL or `x-forwarded-proto: https`.
 * Every document's head carries the deployable's name as `<title>` and links the build's entry CSS and `/keel-mark.svg`
 * icon; in dev it links `/@keel/styles.css?d=<deployable>` in the entry CSS's place (`headHtml`, k.head Server).
 * `std` (a `.keel/std.json`) is read once and bound to `ctx` for `stdConfig`: missing, malformed or hand-edited
 * rejects with E1160, a value failing its package's registered schema with E1158 (k.module Std config).
 * After startup each `runners` entry of the served deployable's modules runs once on `ctx` (`keepRunning`: a rejection is
 * a `diag` and a rerun 1,000 ms later on `ctx.clock`); `close()` aborts their signal and open event streams and
 * resolves when every `run` has settled. `ctx` is bound for the module service clients (`bindModules`). A request whose path
 * no route here matches but a peer serves (by `routes.json` in `artifacts`) is forwarded to it unless it carries
 * `x-keel-forwarded` (k.topology Calls and peers; `forward`), and logs its `req` record like a served one. `origin`
 * replaces the request's origin in `url`, the same-site check and `Secure`; with it, no W1557. An `allow` entry that is
 * not an http(s) origin rejects with E1560 naming its index, never its value; with any entry, every API-route response
 * carries `vary: origin` (k.hosting Allowed origins). An API route's guards, loaders and actions get the request's
 * `bearer` (`bearerOf`, k.api Bearer), whose revealed text no `diag` holds; its response to a request carrying
 * `authorization` is `cache-control: no-store`. An event-stream GET past `maxStreams` (default 1,000) open streams
 * gets 503 `keel.busy` (`data: { limit }`) and runs no loader; a stream frees its place when it ends. A `maxStreams` that is
 * not an integer of at least 1 rejects with E1560.
 * `identity` is the project's identity source (k.user): a request at its `handle.path` or under it goes to `handle.fn`
 * (`handle`), and every routed one gets the `user` `userOf` answers; a `handle.path` not of lowercase `/` segments, at
 * or under `/assets` (the built files), or with a route whose literal path is at or under it, rejects with E1579; no
 * page matches at or under it (a `:param` route that would fit there is not matched). A caller cookie a deployable with `caller: { days }` mints carries
 * `Max-Age`; service client calls made on `ctx` sign their `user` as `x-keel-user` under `secret`. With `identity`,
 * `GET /__keel/user` answers the request's `user` to the page's router (`userEntry`, k.guards Client).
 * Every response carries the k.security headers (`secured`); every document its own nonce policy (report-only in dev),
 * any other response `default-src 'none'; frame-ancestors 'none'`. `POST /__keel/csp` takes policy reports before any
 * write check or route (`cspReport`) and logs `csp` records.
 */
export function createApp(opts: AppOptions): Promise<ServerApp> {
  // Startup and the runners it starts are not a request, even when the app is made inside one (`serving`).
  return serving.run(undefined, () => startApp(opts));
}

async function startApp(opts: AppOptions): Promise<ServerApp> {
  // A task in a request's work is server work: E1209 (k.task), with its message.
  const inRequest = (): boolean => serving.getStore() !== undefined;
  serverProcess.apps.add(inRequest);
  serverProcess.message = TASK_WHERE_NO_PAGE;
  installServerDom();
  noteRequestSecrets();
  refuseModuleWrites();
  const routes = opts.routes ?? routeTable();
  const { located: table, table: byId } = compileRoutes(routes);
  const runners = opts.runners ?? {};
  const modules = new Set([...routes.contracts.map((c) => c.module), ...Object.keys(runners)]);
  const origin = opts.origin === undefined ? undefined : new URL(opts.origin).origin;
  const mode = opts.mode ?? "production";
  // The start of the text window and the fingerprint's key, read once (k.serverlog Thrown values); a malformed
  // KEEL_LOG_THROWN is E1596 before anything is served.
  const until = logThrownUntil(envValue("KEEL_LOG_THROWN"), opts.ctx.clock.now());
  const fingerprint = await fingerprintOf(envValue("KEEL_SECRET"));
  const env = nodeEnv();
  const deployed = mode === "production" && env !== "development" && env !== "test";
  if (deployed && opts.assets === undefined)
    throw codedError(
      "E1555",
      "assets: a production server needs its client build; run `keel build` and pass createApp({ assets: 'dist/<deployable>' })",
    );
  // A short key makes the caller HMAC guessable, `""` public.
  if (opts.secret !== undefined && new TextEncoder().encode(opts.secret).length < 32)
    throw codedError(
      "E1556",
      "secret: createApp({ secret }) needs at least 32 bytes; pass 32+ random bytes from the env",
    );
  if (opts.maxStreams !== undefined && !(Number.isInteger(opts.maxStreams) && opts.maxStreams >= 1))
    throw codedError("E1560", "maxStreams: createApp({ maxStreams }) needs an integer of at least 1");
  // A library's mount and the routes of every deployable must not overlap (k.user Rules).
  const mountPath = opts.identity?.handle?.path;
  if (
    mountPath !== undefined &&
    (!/^(\/[a-z0-9-]+)+$/.test(mountPath) ||
      `${mountPath}/`.startsWith("/assets/") ||
      table.some((r) => `${r.def.path}/`.startsWith(`${mountPath}/`)))
  )
    throw codedError("E1579", "identity handle.path: lowercase / segments, not /assets, no route under it");
  if (opts.std !== undefined) bindStd(opts.ctx, await loadStd(opts.std));
  const log = opts.log;
  if (deployed && opts.secret === undefined)
    log?.write(
      diagLine(log.format, {
        code: "W1556",
        message: "secret: none given, so callers reset on restart and differ per instance; pass createApp({ secret })",
      }),
    );
  // Unset, a plain-http hop without x-forwarded-proto gets an unprefixed, non-Secure cookie.
  if (deployed && opts.secure === undefined && origin === undefined)
    log?.write(
      diagLine(log.format, {
        code: "W1557",
        message:
          "secure: not set, so the caller cookie is Secure only on https; set an https KEEL_ORIGIN or pass createApp({ secure: true })",
      }),
    );
  const top = declaredTopology(opts.topology, opts.origins);
  const served = selectDeployable(top, table, modules, opts.deployable);
  chainClash(table);
  // Every route of the table, not only the served ones: a path this server forwards to a peer is marked too.
  const marks = secretSegments(table);
  const name = opts.deployable ?? Object.keys(top)[0] ?? "";
  const hostedName = Object.keys(top).find((n) => top[n]?.adapter === "client" && top[n]?.servedBy === name);
  const hosted = hostedName === undefined ? undefined : top[hostedName];
  // The app's own origins known here: the public origin and each URL peer's (k.origins Frame).
  const ownOrigins = new Set<string>(origin === undefined ? [] : [origin]);
  for (const p of Object.values(opts.peers ?? {}))
    if (typeof p === "string" || p instanceof URL) {
      const at = URL.canParse(p) ? new URL(p).origin : "null";
      if (at !== "null") ownOrigins.add(at);
    }
  for (const who of [name, hostedName]) {
    const framed = who === undefined ? undefined : ownFrame(top[who]?.origins, ownOrigins);
    if (framed !== undefined) throw codedError("E1590", `${who}: origins.frame: ${framed} is the app's own origin`);
  }
  const built = mode === "production" && opts.assets !== undefined ? await loadAssets(opts.assets, hosted) : undefined;
  const schemes = await readSchemes(opts.artifacts);
  const sv: Served = {
    table: served,
    ctx: opts.ctx,
    mode,
    routes,
    byId,
    maxBody: opts.maxBodyBytes ?? DEFAULT_MAX_BODY,
    inspectOrigins: opts.inspect?.origins ?? [],
    keys: await callerSigner(opts.secret, opts.deployable ?? "", opts.ctx.random),
    secure: opts.secure,
    built,
    entry:
      built?.entry ??
      (opts.deployable === undefined ? ENTRY_PATH : `${ENTRY_PATH}?d=${encodeURIComponent(opts.deployable)}`),
    css: built?.css ?? (mode === "dev" ? [`${STYLES_PATH}?d=${encodeURIComponent(name)}`] : []),
    name,
    origin,
    allow: new Set(
      (opts.allow ?? []).map((o, i) => {
        const v = originOf(o);
        if (v === undefined) throw codedError("E1560", `allow[${i}] is not an http(s) origin`);
        return v;
      }),
    ),
    lifecycle: new AbortController(),
    maxStreams: opts.maxStreams ?? DEFAULT_MAX_STREAMS,
    streams: { open: 0 },
    eager: new Set(),
    nothing: new Set(),
    reports: { open: false, logged: 0, dropped: 0, sources: new Map() },
    frames: appFrames(opts.artifacts, (message) =>
      log?.write(diagLine(log.format, { code: "keel.unexpected", message })),
    ),
    thrown: thrownLog(fingerprint, () => mode === "dev" || (until !== undefined && opts.ctx.clock.now() < until)),
    ...(log === undefined ? {} : { log }),
    identity: opts.identity,
    days: top[name]?.caller?.days,
    origins: top[name]?.origins,
    framed: new Set(),
    schemes: schemes.both,
    themes: schemes.themes,
  };
  const peers = opts.peers ?? {};
  const forwards = await peerPaths(opts.artifacts, top, Object.keys(peers));
  const warned = new Set<string>();
  const hono = new Hono();
  // The route id each request matched, for the last resort's record.
  const routeOf = heldMap<Request, string>();
  // The last resort: a throw past every guard of the handler (the app's `log.write`, say) is a bare 500 and one fixed
  // `diag` naming the matched route id when there is one; nothing of the thrown value is read, so none of it reaches a
  // response, the log or stderr. When that `diag` cannot be written either, `logUnwritable` writes its one fixed record
  // to stderr in the log's format. Hono's own handler prints an `Error` to stderr and rethrows anything else, so it is
  // replaced and `fetch` never rejects.
  const lastResort = (req: Request): Response => {
    const id = routeOf.get(req);
    const message = `request handler threw${id === undefined ? "" : ` in ${id}`}`;
    const wrote = attempted(() => log?.write(diagLine(log.format, { code: "keel.unexpected", message })));
    if (!wrote.ok) logUnwritable(log?.format ?? "compact");
    return crashed(sv.mode, unexpected("request handler threw")).response;
  };
  hono.onError((_thrown, c) => lastResort(c.req.raw));
  hono.all("*", async (c) => {
    const raw = c.req.raw;
    const t0 = sv.ctx.clock.now();
    const path = new URL(raw.url).pathname;
    const inspecting = sv.mode === "dev" && path === INSPECT_PATH;
    const peer = inspecting || raw.headers.has("x-keel-forwarded") ? undefined : peerOf(forwards, path);
    const matched = inspecting ? null : matchUrl(served, path, mountPath).route;
    if (matched !== null) routeOf.set(raw, matched.id);
    const at = peer === undefined || matched !== null ? undefined : peers[peer.deployable];
    const gate = inspecting ? inspectAllowed(raw, sv.inspectOrigins) : undefined;
    // An allowed origin (k.hosting): granted on API routes only, by exact match of its serialized origin.
    const from = raw.headers.get("origin") ?? "";
    const known = sv.allow.has(from);
    const hit = sv.allow.size > 0 ? matched : null;
    const api = hit?.def.kind === "api" && known ? hit : undefined;
    const cross = known && raw.headers.get("sec-fetch-site") === "cross-site" && !warned.has(from);
    if (cross) warned.add(from);
    // Inspect is answered before any request scope exists, so its graph is the app's alone.
    // Each request runs in its own `requestSecrets` set: every `Secret` made or revealed while it runs joins it (k.privacy). The
    // sets outlive `routed` so the `req` path is scrubbed with them too.
    const secrets = new Set<string>();
    slotSince.set(secrets, noteRequestSecrets());
    const pii = new Set<string>();
    // The two sets count toward one cap (k.privacy Cost).
    tallyOf(pii, secrets);
    // While it runs, and in all the work it schedules, a write to a module store throws E1256 (`serving`, `refuseModuleWrites`).
    const routed = () =>
      requestSecrets.run(secrets, () =>
        serving.run({ route: matched?.id ?? "-", pii, secrets }, async () => {
          // Only an API route reads `authorization` (k.api Bearer); the token is a `Secret` and the header is not kept.
          const rq = {
            scope: scope(() => undefined, { detached: true }),
            caller: callerOf(raw, sv),
            user: "",
            bearer: matched?.def.kind === "api" ? bearerOf(raw) : undefined,
            allowed: api !== undefined,
            held: new Map(),
            pii,
            secrets,
          };
          isolate(rq.scope);
          const r = await attempted(() => handle(sv, raw, rq, c));
          rq.scope.dispose();
          if (!r.ok) return r;
          const diags = r.value.diags.map((d) => scrubbedDiag(d, rq));
          return { ok: true as const, value: { ...r.value, diags } };
        }),
      );
    // A preflight from an allowed origin to an API route: no guard, loader or action runs.
    const pre = api !== undefined && raw.method === "OPTIONS" && raw.headers.has("access-control-request-method");
    // A `local: true` route answers this machine alone (k.contract Local routes): checked before anything of it runs.
    const refusedLocal = matched?.def.local === true && !localAllowed(raw, remoteOf(c.env), targetOf(c.env));
    const ran = refusedLocal
      ? { ok: true as const, value: { response: denied("local route refused"), route: matched?.id, diags: [] } }
      : pre
        ? { ok: true as const, value: { response: new Response(null, { status: 204 }), route: hit?.id, diags: [] } }
        : path === CSP_PATH
          ? await attempted(() => cspReport(raw, sv, log, reportSource(raw, c.env)))
          : at !== undefined
            ? await attempted(() => forward(raw, at, sv))
            : gate === undefined || (gate.ok && raw.method !== "GET")
              ? await routed()
              : await attempted(() =>
                  (gate.ok
                    ? inspectResponse(opts.artifacts, gate.allow, sv.ctx)
                    : Promise.resolve({ response: denied("inspect origin refused"), diags: [] })
                  ).then((r) => ({ ...r, route: undefined })),
                );
    // A server bug's thrown text is scrubbed whole before it is clipped for the dev body (`scrubbedCause`).
    const h = ran.ok ? ran.value : crashed(sv.mode, scrubbedCause(ran.error, { secrets, pii }));
    // Every API-route response varies by origin once any origin is allowed, so a shared cache keeps them apart.
    const response = secured(
      hit?.def.kind !== "api"
        ? h.response
        : withCors(h.response, api && from, api && pre ? allowAt(served, api).join(", ") : undefined),
      raw,
      sv,
    );
    // A response a token may have unlocked is per-token data: nothing keeps it (k.api Bearer).
    if (matched?.def.kind === "api" && raw.headers.has("authorization"))
      response.headers.set("cache-control", "no-store");
    if (log !== undefined) {
      if (cross)
        log.write(
          diagLine(log.format, {
            code: "W1567",
            message: `${from} is cross-site: the caller cookie cannot reach it; use one registrable domain or one origin`,
          }),
        );
      for (const d of h.diags) log.write(diagLine(log.format, d));
      const ms = Math.max(0, Math.round(sv.ctx.clock.now() - t0));
      // The path as the log may hold it: each segment where a route of `routes` has a secret or `.pii()` param is
      // `[secret]` or `[pii]` whatever its spelling, a longer path cut there (`secretSegments`), then the request's own
      // values are scrubbed; a request that never ran has empty sets.
      const shown = redacted(marks(path), { secrets, pii });
      log.write(reqLine(log.format, { method: raw.method, path: shown, route: h.route, status: response.status, ms }));
    }
    return response;
  });
  // A runner's records are scrubbed with the set of the `run` that rejected (`keepRunning`); a runner has no pii set.
  const failed = (thrown: unknown, frames: readonly string[], secrets: Set<string>) => {
    const records = sv.thrown("keel.unexpected", "runner rejected, rerun in 1000 ms: ", thrown, frames);
    for (const d of records) log?.write(diagLine(log.format, scrubbedDiag(d, { secrets, pii: new Set() })));
  };
  // A throw `supervise` takes on the served ctx is one record by the same rules (k.supervise Report).
  const unsupervise = onSupervised(sv.ctx, (id, thrown) => {
    for (const d of sv.thrown("keel.unexpected", `supervised ${id} threw: `, thrown, sv.frames(thrown)))
      log?.write(diagLine(log.format, scrubbedDiag(d, { secrets: new Set(), pii: new Set() })));
  });
  const app: ServerApp = {
    fetch: async (req, connection) => {
      const r = await attempted(() => hono.fetch(req, connection));
      return r.ok ? r.value : lastResort(req);
    },
    close: async () => {
      serverProcess.apps.delete(inRequest);
      sv.lifecycle.abort();
      unbind();
      unsupervise();
      await Promise.all(await running);
    },
  };
  const unbind = bindModules(
    sv.ctx,
    opts.topology,
    sv.name,
    opts.deployable ?? "",
    app,
    peers,
    (to, method, url, user, body) => sv.keys.assert(method, url, user, to, body, sv.ctx.clock.now()),
  );
  const own = opts.topology[sv.name]?.modules ?? [];
  // Each runner's `run` enters its own scrub scope (`keepRunning`), even when this app is made inside a request.
  const running = Promise.resolve().then(() =>
    own.flatMap((m) => runners[m] ?? []).map((r) => keepRunning(r, sv.ctx, sv.lifecycle.signal, failed, sv.frames)),
  );
  return app;
}
