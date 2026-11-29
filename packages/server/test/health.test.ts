// health (k.process Health): the probe's answer by method and mark; any other path is not answered. Seed 1337.
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { health } from "../src/internal/health.ts";

const at = (path: string, method = "GET") => new Request(`http://localhost${path}`, { method });

describe("health", () => {
  it("GET answers 200 ok while healthy and 503 unhealthy once marked, with the three headers", async () => {
    for (const [unhealthy, status, body] of [
      [false, 200, '{"status":"ok"}'],
      [true, 503, '{"status":"unhealthy"}'],
    ] as const) {
      const r = health(at("/__keel/health"), unhealthy);
      expect(r?.status).toBe(status);
      expect(await r?.text()).toBe(body);
      expect(r?.headers.get("content-type")).toBe("application/json");
      expect(r?.headers.get("cache-control")).toBe("no-store");
      expect(r?.headers.get("x-content-type-options")).toBe("nosniff");
    }
  });

  it("HEAD has the status and no body; another method is 405 with allow", async () => {
    const head = health(at("/__keel/health", "HEAD"), true);
    expect(head?.status).toBe(503);
    expect(head?.body).toBeNull();
    for (const m of ["POST", "PUT", "DELETE", "PATCH", "OPTIONS"]) {
      const r = health(at("/__keel/health", m), false);
      expect(r?.status).toBe(405);
      expect(r?.headers.get("allow")).toBe("GET, HEAD");
    }
  });

  it("property: any other path is left to the app, a query on the health path is still answered", () => {
    fc.assert(
      fc.property(fc.webPath(), fc.boolean(), (p, unhealthy) => {
        const path = p.startsWith("/") ? p : `/${p}`;
        const r = health(at(path), unhealthy);
        if (new URL(`http://localhost${path}`).pathname === "/__keel/health") expect(r).toBeDefined();
        else expect(r).toBeUndefined();
        expect(health(at(`/__keel/health?x=${String(unhealthy)}`), unhealthy)?.status).toBe(unhealthy ? 503 : 200);
      }),
      { seed: 1337, numRuns: 100 },
    );
  });
});
