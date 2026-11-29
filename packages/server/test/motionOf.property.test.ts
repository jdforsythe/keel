// The keel-motion cookie (k.motion Choice): `reduce` alone turns on reduced motion. Seed 1337.
import * as fc from "fast-check";
import { describe, expect, test } from "vitest";
import { motionOf } from "../src/internal/motionOf.ts";

const req = (cookie: string): Request => new Request("http://localhost/", { headers: { cookie } });

describe("motionOf", () => {
  test("is `reduce` exactly when the keel-motion value is `reduce`, among other cookies (property)", () => {
    fc.assert(
      fc.property(fc.stringMatching(/^[a-z]{0,8}$/), fc.boolean(), (v, first) => {
        const parts = [`keel-motion=${v}`, "keel-theme=calm"];
        const cookie = (first ? parts : parts.reverse()).join("; ");
        expect(motionOf(req(cookie))).toBe(v === "reduce" ? "reduce" : undefined);
      }),
      { seed: 1337, numRuns: 80 },
    );
  });

  test("another cookie whose name ends in keel-motion is not it", () => {
    expect(motionOf(req("x-keel-motion=reduce"))).toBeUndefined();
  });
});
