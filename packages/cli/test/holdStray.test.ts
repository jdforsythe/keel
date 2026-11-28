// k.process Stray rejections: each rejection no code handled is one E1577 record, though the command evaluates the same
// app code in several steps and processes.
import fc from "fast-check";
import { afterEach, describe, expect, it } from "vitest";
import { heldStrays } from "../src/internal/heldStrays.ts";
import { holdStray } from "../src/internal/holdStray.ts";
import { makeDiag } from "../src/internal/makeDiag.ts";

const M = "uncaught rejection in work of route -: Error #9f2995b8";
const bare = (message = M) => makeDiag("E1577", message, { see: "k.process" });
const at = (line: number, message = M) =>
  makeDiag("E1577", message, { path: "modules/app/boot.ts", line, col: 20, see: "k.process" });

afterEach(() => {
  heldStrays.splice(0);
});

describe("holdStray", () => {
  it("holds one record for the same rejection seen unlocated and located, in either order, keeping the located one", () => {
    holdStray(bare());
    holdStray(at(8));
    holdStray(bare());
    expect(heldStrays).toEqual([at(8)]);
    heldStrays.splice(0);
    holdStray(at(8));
    holdStray(bare());
    holdStray(at(8));
    expect(heldStrays).toEqual([at(8)]);
  });

  it("keeps a record per site, and per form", () => {
    holdStray(at(8));
    holdStray(at(9));
    holdStray(bare("uncaught rejection in work of route -: TypeError #00000000"));
    expect(heldStrays).toHaveLength(3);
  });

  it("for any sequence of sightings, holds one record per located site of a form, or one unlocated where none is located", () => {
    fc.assert(
      fc.property(
        fc.array(fc.option(fc.integer({ min: 1, max: 4 }), { nil: undefined }), { maxLength: 12 }),
        (seen) => {
          heldStrays.splice(0);
          for (const line of seen) holdStray(line === undefined ? bare() : at(line));
          const sites = new Set(seen.filter((l) => l !== undefined));
          const want = sites.size > 0 ? sites.size : seen.length > 0 ? 1 : 0;
          expect(heldStrays).toHaveLength(want);
          if (sites.size > 0) expect(heldStrays.every((d) => d.path !== undefined)).toBe(true);
        },
      ),
      { seed: 1337 },
    );
  });
});
