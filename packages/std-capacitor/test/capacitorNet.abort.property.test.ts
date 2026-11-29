// net.fetch over the native plugin: an abort at any point of a request's life (before the answer, between chunks,
// after the last chunk, after a failure, whether the body is being read or not) cancels the native request at most
// once (exactly once while the request is live), removes each listener exactly once, and leaves nothing pending.
// @vitest-environment happy-dom
import fc from "fast-check";
import { afterEach, describe, expect, test, vi } from "vitest";
import { capacitorNet } from "../src/internal/capacitorNet.ts";
import { fakeKeelHttp } from "./fakeKeelHttp.ts";

vi.mock("@capacitor/core", async (original) => {
  const actual = await original<typeof import("@capacitor/core")>();
  const { fakeKeelHttp: f } = await import("./fakeKeelHttp.ts");
  return { ...actual, registerPlugin: () => f.plugin };
});

const ORIGIN = new URL("https://golden-1.example");
const POLL = { interval: 1 };
const b64 = (b: Uint8Array): string => Buffer.from(b).toString("base64");
const turns = async (): Promise<void> => {
  for (let i = 0; i < 20; i++) await Promise.resolve();
  await new Promise<void>((r) => setImmediate(r));
};

/** Where the abort comes: before the headers, after `n` chunks, after the end, or after a failure. */
type At =
  | { readonly kind: "before" }
  | { readonly kind: "chunks"; readonly n: number }
  | { readonly kind: "end" | "fail" };
const at: fc.Arbitrary<At> = fc.oneof(
  fc.constant<At>({ kind: "before" }),
  fc.integer({ min: 0, max: 4 }).map((n): At => ({ kind: "chunks", n })),
  fc.constantFrom<At>({ kind: "end" }, { kind: "fail" }),
);

describe("capacitorNet: an abort at any point of a request", () => {
  afterEach(() => fakeKeelHttp.reset());

  test("cancels the native request once while it is live, removes each listener once, and leaves nothing pending", async () => {
    await fc.assert(
      fc.asyncProperty(at, fc.boolean(), fc.boolean(), async (when, reading, twice) => {
        fakeKeelHttp.reset();
        const abort = new AbortController();
        const pending = capacitorNet(ORIGIN).fetch(new Request(`${ORIGIN.origin}/x`, { signal: abort.signal }));
        await vi.waitFor(() => expect(fakeKeelHttp.ids.length).toBe(1), POLL);
        const id = fakeKeelHttp.ids[0] ?? "";
        if (when.kind === "before") {
          abort.abort();
          if (twice) abort.abort();
          await expect(pending).rejects.toBe(abort.signal.reason);
        } else {
          fakeKeelHttp.head(id, { status: 200, headers: {} });
          const res = await pending;
          const reader = reading ? res.body?.getReader() : undefined;
          // Settled by the time it is awaited below: with a chunk when one came, else the end, the failure or the abort.
          const read = reader?.read().then(
            () => "read",
            () => "rejected",
          );
          const n = when.kind === "chunks" ? when.n : 2;
          for (let i = 0; i < n; i++) fakeKeelHttp.emit("chunk", { id, data: b64(new Uint8Array([i + 1])) });
          if (when.kind === "end") fakeKeelHttp.emit("end", { id });
          if (when.kind === "fail") fakeKeelHttp.emit("fail", { id, message: "reset" });
          await turns();
          abort.abort();
          if (twice) abort.abort();
          await turns();
          if (read !== undefined) expect(["read", "rejected"]).toContain(await read);
        }
        await turns();
        const live = when.kind === "before" || when.kind === "chunks";
        expect(fakeKeelHttp.cancelled).toEqual(live ? [id] : []);
        expect([...fakeKeelHttp.removed].sort()).toEqual(["chunk", "end", "fail"]);
        expect(fakeKeelHttp.live()).toBe(0);
        // Events after the end reach no listener and nothing is pending.
        fakeKeelHttp.emit("chunk", { id, data: b64(new Uint8Array([9])) });
        fakeKeelHttp.emit("end", { id });
        expect(fakeKeelHttp.cancelled.length).toBeLessThanOrEqual(1);
        expect(fakeKeelHttp.removed).toHaveLength(3);
      }),
      { seed: 1337, numRuns: 120 },
    );
  });
});
