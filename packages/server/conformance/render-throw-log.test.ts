// @vitest-environment happy-dom
// k.server, Log "Stdout log (OUTPUT.md), a record per event: `req`, `diag` per diagnostic or uncaught throw (personal data dropped, k.privacy; a throw's `frames`: k.deploy), `csp` (k.security), `reload`; `createApp({ log: { format: 'compact' | 'json', write } })` gets each line. A component's throw while the server renders a route level (its component, its `errorElement`, the root default alert) is one `diag` `keel.unexpected` `render <id> threw: ` then the thrown value's form (k.serverlog Thrown values), `<id>` that level's route id, with its `frames`; a thrown kernel code keeps its own record. A throw past the handler's guards (a throwing `log.write`) is a bare 500 and one fixed `keel.unexpected` `diag` naming the matched route id, if any; if that write throws, one fixed stderr line, once per process. Neither holds a thrown or request value."
// Spec: k.server, clause "In production, a page component of route `app.c` that throws `Error('bad ' + v)` while rendering, `v` a `.pii()` field of its loader's output, answers 500 and logs one `req` record with status 500 and one `diag` `keel.unexpected` whose message matches `^render app\.c threw: Error #[0-9a-f]{8}( at \S+:\d+)?$`; with `mode: 'dev'` a second `diag` follows whose message is `render app.c threw: Error: bad [pii]`, and with `v` a field that is not `.pii()`, `render app.c threw: Error: bad ` followed by `v`'s value."
// k.serverlog, Thrown values "A value thrown out of ... a render ... is written by what the code says of it, never by its text."
// Seed: 1337 (fc.assert below). Marked values are lowercase letters, unmarked ones digits, so no unmarked text can hide or mimic a marked value.
// ASSUMPTION (spec silent): "with `v` a field that is not `.pii()`" is under `mode: 'dev'`, as the clause's sentence runs; a page component reads its loader's output as `props.data` (a plain DOM component, the folder's fixtures do the same); records are json lines whose `kind` is `req` or `diag`, a `req` record has `status`, and a diag's `code` and `message` are keys of the record.
import { createCtx } from "@keel/ctx";
import { loader, manifest } from "@keel/router";
import { contract } from "@keel/router/contract";
import { ok, s } from "@keel/schema";
import { topology } from "@keel/server";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { SEED, createApp } from "./fixtures.ts";

const appContract = contract("app", { "app.c": { path: "/c" } });
const marked = s.object({ v: s.string().pii("contact") });
const plain = s.object({ v: s.string() });
const FORM = /^render app\.c threw: Error #[0-9a-f]{8}( at \S+:\d+)?$/;

/** Serves `GET /c` in `mode` in json format, the page throwing `Error('bad ' + v)` with `v` the loader's output field. */
async function serve(output: typeof marked | typeof plain, v: string, mode: "production" | "dev" = "production") {
  const lines: string[] = [];
  const routes = manifest(appContract, {
    "app.c": {
      component: (p: object): Node => {
        const data: unknown = Reflect.get(p, "data");
        const field: unknown = typeof data === "object" && data !== null ? Reflect.get(data, "v") : undefined;
        throw new Error("bad " + String(field));
      },
      loader: loader(appContract, "app.c", { output }, () => Promise.resolve(ok({ v }))),
    },
  });
  const app = await createApp({
    topology: topology({ web: { modules: ["app"], adapter: "node" } }),
    routes,
    ctx: createCtx({ mode: "sim", seed: SEED }),
    mode,
    log: { format: "json", write: (l: string) => void lines.push(l) },
  });
  const res = await app.fetch(new Request("http://localhost/c", { headers: { accept: "text/html" } }));
  const body = await res.text();
  const records = lines.map((l): object => {
    const v: unknown = JSON.parse(l);
    if (typeof v !== "object" || v === null) throw new Error(`not a record: ${l}`);
    return v;
  });
  return { status: res.status, body, text: lines.join("\n"), records };
}
const ofKind = (records: readonly object[], kind: string): object[] =>
  records.filter((r) => Reflect.get(r, "kind") === kind);
const messageOf = (r: object | undefined): string => String(Reflect.get(r ?? {}, "message"));

describe("k.server Log: a component's throw while the server renders a route level is one `keel.unexpected` diag `render <id> threw: ` then the thrown value's form", () => {
  it("In production, a page component of route `app.c` that throws `Error('bad ' + v)` while rendering, `v` a `.pii()` field of its loader's output, answers 500 and logs one `req` record with status 500 and one `diag` `keel.unexpected` whose message matches `^render app\\.c threw: Error #[0-9a-f]{8}( at \\S+:\\d+)?$`", async () => {
    await fc.assert(
      fc.asyncProperty(fc.stringMatching(/^[a-z]{6,12}$/), async (v) => {
        const r = await serve(marked, v);
        expect(r.status).toBe(500);
        const reqs = ofKind(r.records, "req");
        expect(reqs).toHaveLength(1);
        expect(Reflect.get(reqs[0] ?? {}, "status")).toBe(500);
        const diags = ofKind(r.records, "diag");
        expect(diags).toHaveLength(1);
        expect(Reflect.get(diags[0] ?? {}, "code")).toBe("keel.unexpected");
        expect(messageOf(diags[0])).toMatch(FORM);
        expect(r.text).not.toContain(v);
        expect(r.text).not.toContain("bad ");
        expect(r.body).not.toContain(v);
      }),
      { seed: SEED, numRuns: 20 },
    );
  });

  it("in production, with `v` a field that is not `.pii()`, the one `diag` holds the form and no thrown text either", async () => {
    await fc.assert(
      fc.asyncProperty(fc.stringMatching(/^[0-9]{6,12}$/), async (v) => {
        const r = await serve(plain, v);
        expect(r.status).toBe(500);
        const diags = ofKind(r.records, "diag");
        expect(diags).toHaveLength(1);
        expect(messageOf(diags[0])).toMatch(FORM);
        expect(r.text).not.toContain(`bad ${v}`);
      }),
      { seed: SEED, numRuns: 20 },
    );
  });

  it("with `mode: 'dev'` a second `diag` follows whose message is `render app.c threw: Error: bad [pii]`", async () => {
    await fc.assert(
      fc.asyncProperty(fc.stringMatching(/^[a-z]{6,12}$/), async (v) => {
        const r = await serve(marked, v, "dev");
        expect(r.status).toBe(500);
        const diags = ofKind(r.records, "diag");
        expect(diags).toHaveLength(2);
        expect(Reflect.get(diags[0] ?? {}, "code")).toBe("keel.unexpected");
        expect(messageOf(diags[0])).toMatch(FORM);
        expect(messageOf(diags[1])).toBe("render app.c threw: Error: bad [pii]");
        expect(r.text).not.toContain(v);
      }),
      { seed: SEED, numRuns: 20 },
    );
  });

  it("with `mode: 'dev'` and `v` a field that is not `.pii()`, the second `diag` is `render app.c threw: Error: bad ` followed by `v`'s value", async () => {
    await fc.assert(
      fc.asyncProperty(fc.stringMatching(/^[0-9]{6,12}$/), async (v) => {
        const r = await serve(plain, v, "dev");
        expect(r.status).toBe(500);
        const diags = ofKind(r.records, "diag");
        expect(diags).toHaveLength(2);
        expect(messageOf(diags[0])).toMatch(FORM);
        expect(messageOf(diags[1])).toBe(`render app.c threw: Error: bad ${v}`);
      }),
      { seed: SEED, numRuns: 20 },
    );
  });

  it("the record holds the throw's `frames`", async () => {
    const r = await serve(plain, "123456");
    const diag = ofKind(r.records, "diag")[0] ?? {};
    expect(Array.isArray(Reflect.get(diag, "frames"))).toBe(true);
  });
});
