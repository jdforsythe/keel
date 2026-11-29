// `createPlan`'s refusals (k.create, k.create-folder) at their edges: the section each refusal names, a name cut at 24
// characters, the `--name` hint cut at 40 without a trailing dash, the marker's path with and without a folder, and a
// Node version that does not read as one.
import { describe, expect, it } from "vitest";
import { type CreateInput, createPlan } from "../src/create/index.ts";

type Refusal = { code: string; path: string; message: string; see: string };

function refusal(over: Partial<CreateInput>): Refusal {
  const r = createPlan({ version: "0.4.2", nodeVersion: "22.15.0", skills: [], folder: "shop", ...over });
  if (r.ok) throw new Error("expected a refusal, got a plan");
  const d = r.error.data;
  return { code: d.code, path: d.path, message: d.message, see: d.see };
}

describe("createPlan refusals: the section each names", () => {
  it("E1360 (a folder that is not empty) names k.create-folder", () => {
    const r = refusal({ listing: ["notes.txt"] });
    expect([r.code, r.see]).toEqual(["E1360", "k.create-folder"]);
  });
  it("E1366 (another run's marker) names k.create-folder", () => {
    const r = refusal({ listing: [".keel-create"] });
    expect([r.code, r.see]).toEqual(["E1366", "k.create-folder"]);
  });
  it("E1352 (a bad name) names k.create", () => {
    const r = refusal({ name: "Shop" });
    expect([r.code, r.see]).toEqual(["E1352", "k.create"]);
  });
});

describe("createPlan refusals: a name in the message is cut at 24 characters", () => {
  it("a name of exactly 24 characters is printed whole", () => {
    const name = `A${"b".repeat(23)}`;
    expect(refusal({ name }).message).toContain(`project name ${name} is not`);
  });
  it("a name of 25 characters is printed as its first 21 and an ellipsis", () => {
    const name = `A${"b".repeat(24)}`;
    expect(refusal({ name }).message).toContain(`project name ${name.slice(0, 21)}... is not`);
  });
});

describe("createPlan refusals: the --name hint", () => {
  it("a suggestion of 40 characters is given whole", () => {
    const name = `${"A".repeat(20)} ${"b".repeat(19)}`;
    expect(refusal({ name }).message).toMatch(new RegExp(`--name ${"a".repeat(20)}-${"b".repeat(19)}$`));
  });
  it("a suggestion of 41 characters is cut to 40, and a dash it then ends in is dropped", () => {
    const name = `${"A".repeat(39)} b`;
    expect(refusal({ name }).message).toMatch(new RegExp(`--name ${"a".repeat(39)}$`));
  });
  it("a suggestion of 42 characters is cut to its first 40", () => {
    const name = `${"A".repeat(30)} ${"b".repeat(11)}`;
    expect(refusal({ name }).message).toMatch(new RegExp(`--name ${"a".repeat(30)}-${"b".repeat(9)}$`));
  });
});

describe("createPlan refusals: the marker's path", () => {
  it("is the marker alone for the folder `.`, and under the folder otherwise", () => {
    expect(refusal({ folder: ".", realPath: "/x/shop", listing: [".keel-create"] }).path).toBe(".keel-create");
    expect(refusal({ folder: "shop", listing: [".keel-create"] }).path).toBe("shop/.keel-create");
  });
  it("the folder `.` takes the project name from its real path", () => {
    const r = refusal({ folder: ".", realPath: "/x/Shop" });
    expect(r.message).toContain("project name Shop is not");
  });
});

describe("createPlan refusals: Node's version", () => {
  it("a version that does not read as one is older than 22.15 (E1362)", () => {
    const r = refusal({ nodeVersion: "unknown" });
    expect([r.code, r.message]).toEqual(["E1362", "Node unknown is older than 22.15; install Node 22.15 or later"]);
  });
});
