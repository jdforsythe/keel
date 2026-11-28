// @vitest-environment node
// The ingest service in plain node (no happy-dom), as its generated entry serves it but over a sim ctx: the home page renders and the
// ingest route answers a GET with 405 (an API route), an unknown path is a readable 404, a recorded session is ingested, a
// caller outside `readers` is denied with 403, a reader lists the archive, and the module's `readers` entry
// reaches the guard through the `std.json` the build derives from the manifests. Seed 1337
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import { bindStd } from "@keel/compiler/std/bindStd";
import { stdConfig } from "@keel/compiler/std/stdConfig";
import { createCtx } from "@keel/ctx";
import { routeTable } from "@keel/router";
import { createApp } from "@keel/server";
import { Session, SessionsConfig } from "@keel/std-sessions";
import { routes as sessions } from "@keel/std-sessions/routes";
import { afterAll, describe, expect, it } from "vitest";
import { routes as ops } from "../modules/ops/routes.ts";
import topology from "../topology.ts";
import { derivedStd } from "./derivedStd.ts";

const BASE = "http://localhost";
/** The build's `std.json`, derived from the tree's manifests in a file of its own. */
const STD = derivedStd(fileURLToPath(new URL("..", import.meta.url)));
afterAll(STD.drop);
/** The hash of the deployed service's reader cookie, as `modules/ops/module.ts` lists it. */
const READER = "h1NjuCrFnI-AX_1RSVPsvEjwe6-Em7G-6PDzHAqbRfA";
/** The deployable's table as its generated entry merges it: `ops` and the placed `sessions` package's routes. */
const routes = routeTable(ops, sessions);

async function service(std?: string) {
  const ctx = createCtx({ mode: "sim", seed: 1337 });
  const app = await createApp({ topology, routes, ctx, deployable: "sessions", ...(std === undefined ? {} : { std }) });
  return { ctx, app };
}

function recorded(n: number): Session {
  const error = { code: "cart.locked", message: "cart is locked", data: null };
  const r = Session.parse({
    v: 1,
    id: `session-${n}`,
    seed: 1337,
    deterministic: true,
    at: n,
    route: { id: "cart.show", params: {}, search: {} },
    state: { cart: { items: [] } },
    events: [{ at: n, kind: "error", route: "cart.show", error }],
    error,
    fingerprint: "",
  });
  if (!r.ok) throw new Error("fixture session does not parse");
  return r.value;
}

const page = async (fetch: (r: Request) => Promise<Response>, path: string) => {
  const res = await fetch(new Request(`${BASE}${path}`, { headers: { accept: "text/html" } }));
  return { status: res.status, headers: res.headers, html: await res.text() };
};
const ingest = (fetch: (r: Request) => Promise<Response>, s: Session, cookie = "") =>
  fetch(
    new Request(`${BASE}/sessions`, {
      method: "POST",
      headers: { accept: "application/json", "content-type": "application/json", ...(cookie ? { cookie } : {}) },
      body: JSON.stringify(Session.encode(s)),
    }),
  );
const list = (fetch: (r: Request) => Promise<Response>, cookie: string) =>
  fetch(new Request(`${BASE}/sessions/list`, { headers: { accept: "application/json", cookie }, redirect: "manual" }));

describe("apps/sessions in plain node", () => {
  it("has no DOM global before createApp", () => {
    expect(typeof document).toBe("undefined");
  });

  it("renders the home page; the ingest route is an API route that answers a GET with 405", async () => {
    const { app } = await service();
    const home = await page(app.fetch, "/");
    expect(home.status).toBe(200);
    expect(home.html).toContain("Keel sessions");
    expect(home.html).toContain('id="ops.home.endpoint"');
    const ingestGet = await page(app.fetch, "/sessions");
    expect([ingestGet.status, ingestGet.headers.get("allow")]).toEqual([405, "POST"]);
  });

  it("titles every page with the deployable name; an unknown path is a readable 404", async () => {
    const { app } = await service();
    expect((await page(app.fetch, "/")).html).toContain("<title>sessions</title>");
    const missing = await page(app.fetch, "/no/such/page");
    expect(missing.status).toBe(404);
    expect(missing.html).toContain("<title>sessions</title>");
    expect(missing.html).toContain("<h1>Not found</h1>");
  });

  it("ingests a session; a caller outside readers is denied with 403; a reader lists it", async () => {
    const { ctx, app } = await service();
    const first = await ingest(app.fetch, recorded(1));
    expect(first.status).toBe(200);
    const token = /keel-caller=([^;]+)/.exec(first.headers.get("set-cookie") ?? "")?.[1] ?? "";
    const cookie = `keel-caller=${token}`;
    expect((await ingest(app.fetch, recorded(2), cookie)).status).toBe(200);

    const denied = await list(app.fetch, cookie);
    expect(denied.status).toBe(403);
    expect(denied.headers.get("location")).toBeNull();
    expect((await denied.json()).error.code).toBe("keel.denied");

    bindStd(ctx, {
      "@keel/std-sessions": { ops: { readers: [createHash("sha256").update(token).digest("base64url")] } },
    });
    const res = await list(app.fetch, cookie);
    expect(res.status).toBe(200);
    const body = JSON.stringify(await res.json());
    expect(body).toContain('"count":2');
    expect(body).toContain("cart.locked");
  });

  it("the module's readers entry reaches the service through the built std.json", async () => {
    const { ctx } = await service(STD.file);
    const readers = Object.values(stdConfig(ctx, "@keel/std-sessions", SessionsConfig)).flatMap((c) => c.readers ?? []);
    expect(readers).toEqual([READER]);
  });
});
