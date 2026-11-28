// @vitest-environment happy-dom
// k.deploy Process, k.server Log, k.privacy Server log: a failure the server awaits (a loader, an action, a guard, an
// API route, a live stream in flight, a component's render) fails that request (500, or the stream's error event and
// its close), reaches neither process listener, logs no `.pii()` input of the request, and the next request answers 200. A floating
// rejection nobody awaits (a library's component or loader) is the process's `unhandledRejection`: the production
// entry writes one E1577 json `diag` naming the route it ran in, with no thrown text, and counts it without a drain
// (`server.mjs` serves on); the request it ran in answers as it would have. Seed 1337.
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { CONTACT, SITES, failingApp, processSide, requestTo, settled } from "./requestRejections.ts";

const side = processSide();
beforeAll(() => expect(side.installed()).toBe(2));
beforeEach(() => {
  side.clear();
  side.swap();
});
afterEach(() => side.restore());
afterAll(() => side.restore());

const parsed = (lines: readonly string[]): unknown[] => lines.map((l): unknown => JSON.parse(l));

describe("a failure the server awaits", () => {
  for (const site of SITES)
    for (const when of [{ kind: "sync" }, { kind: "ticks", n: 3 }, { kind: "timer", ms: 5 }] as const)
      it(`${site}, ${when.kind}: fails the request, reaches no process listener, and the next request answers 200`, async () => {
        const { app, lines } = await failingApp(when);
        const res = await app.fetch(requestTo(site));
        const body = await res.text();
        await settled();
        if (site === "live") {
          expect(res.status).toBe(200);
          expect(body).toContain('"ok":false');
          expect(body).toContain("keel.unexpected");
        } else expect(res.status).toBe(500);
        expect(side.seen).toEqual([]);
        expect(side.stops()).toBe(0);
        expect(body).not.toContain(CONTACT);
        const next = await app.fetch(requestTo("page-ok"));
        expect(next.status).toBe(200);
        expect((await app.fetch(requestTo("api-ok"))).status).toBe(200);
        await app.close();
        const records = parsed(lines);
        // The action posts CONTACT as `.pii()` input: no record holds it. Elsewhere it is the app's own thrown text,
        // which production keeps, scrubbed of the request's values (k.serverlog).
        if (site === "action") expect(lines.join("\n")).not.toContain(CONTACT);
        for (const r of records) expect(r).toMatchObject({ kind: expect.stringMatching(/^(req|diag)$/) });
        expect(records).toContainEqual(expect.objectContaining({ kind: "req", status: site === "live" ? 200 : 500 }));
        // Each writes one `keel.unexpected` diag with its lead; a component's is its render's (k.server Log).
        expect(records).toContainEqual(
          expect.objectContaining({
            kind: "diag",
            code: "keel.unexpected",
            message: expect.stringMatching(/^(loader|action|guard|render) (api|app)\.\w+ threw: /),
          }),
        );
      });
});

describe("a floating rejection nobody awaits", () => {
  for (const [site, route] of [
    ["floating-page", "app.f"],
    ["floating-api", "api.f"],
  ] as const)
    it(`${route}: one E1577 naming the route, no thrown text, counted and no drain; the request answers 200`, async () => {
      const { app, lines } = await failingApp({ kind: "ticks", n: 2 });
      const res = await app.fetch(requestTo(site));
      expect(res.status).toBe(200);
      await res.text();
      await settled();
      await app.close();
      expect(side.seen).toEqual(["unhandledRejection"]);
      expect(parsed(side.records)).toEqual([
        {
          kind: "diag",
          code: "E1577",
          message: expect.stringMatching(
            new RegExp(`^uncaught rejection in work of route ${route.replace(".", "\\.")}: Error #[0-9a-f]{8}`),
          ),
          see: "k.deploy",
          frames: [],
        },
      ]);
      expect(side.stops()).toBe(0);
      expect(side.rejections()).toBe(1);
      expect([...side.records, ...lines].join("\n")).not.toContain(CONTACT);
      expect([...side.records, ...lines].join("\n")).not.toContain("refused");
    });

  it("outside a request names route `-`", async () => {
    void Promise.reject(new Error(`refused ${CONTACT}`));
    await settled();
    expect(parsed(side.records)).toEqual([
      {
        kind: "diag",
        code: "E1577",
        message: expect.stringMatching(/^uncaught rejection in work of route -: Error #[0-9a-f]{8}/),
        see: "k.deploy",
        frames: [],
      },
    ]);
    expect(side.stops()).toBe(0);
    expect(side.rejections()).toBe(1);
  });
});
