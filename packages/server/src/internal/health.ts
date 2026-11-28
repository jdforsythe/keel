import { HEALTH_PATH } from "./HEALTH_PATH.ts";

const HEADERS = {
  "content-type": "application/json",
  "cache-control": "no-store",
  "x-content-type-options": "nosniff",
} as const;

/**
 * The answer to `/__keel/health` (k.process Health), or `undefined` for any other path: `GET` 200 `{"status":"ok"}`
 * while healthy, 503 `{"status":"unhealthy"}` once marked; `HEAD` the same status and headers with no body; another
 * method 405 with `allow: GET, HEAD`. The production entry answers it before `app.fetch`, so it meets no route, guard,
 * identity source or same-site check, and writes no `req` record.
 */
export function health(request: Request, unhealthy: boolean): Response | undefined {
  if (new URL(request.url).pathname !== HEALTH_PATH) return undefined;
  if (request.method !== "GET" && request.method !== "HEAD")
    return new Response(null, { status: 405, headers: { ...HEADERS, allow: "GET, HEAD" } });
  const status = unhealthy ? 503 : 200;
  const body = request.method === "HEAD" ? null : JSON.stringify({ status: unhealthy ? "unhealthy" : "ok" });
  return new Response(body, { status, headers: HEADERS });
}
