import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { TARGETS } from "../docs-check.mjs";
import { SKILL_TARGETS } from "../skill-targets.ts";

const repo = path.join(import.meta.dirname, "..", "..");
const skillsWithEval = fs
  .readdirSync(path.join(repo, "evals", "skills"))
  .filter((f) => f.endsWith(".json"))
  .map((f) => f.slice(0, -".json".length));

describe("the skill token targets", () => {
  it("name every skill with an eval, and the eval specs carry no limit of their own", () => {
    for (const name of skillsWithEval) {
      expect(SKILL_TARGETS[name], name).toBeGreaterThan(0);
      expect(fs.readFileSync(path.join(repo, "evals", "skills", `${name}.json`), "utf8"), name).not.toContain(
        "maxTokens",
      );
    }
  });
  it("hold every skill of .claude/skills at or under its target", () => {
    for (const name of fs.readdirSync(path.join(repo, ".claude", "skills"))) {
      const text = fs.readFileSync(path.join(repo, ".claude", "skills", name, "SKILL.md"), "utf8");
      expect(Math.ceil(text.length / 4), name).toBeLessThanOrEqual(SKILL_TARGETS[name] ?? 0);
    }
  });
  it("publish the entries of the table that have a source in packages/cli/skills", () => {
    const published = Object.keys(SKILL_TARGETS).filter((n) =>
      fs.existsSync(path.join(repo, "packages", "cli", "skills", n, "SKILL.md")),
    );
    expect(Object.keys(TARGETS).sort()).toEqual(published.sort());
    for (const name of published) expect(TARGETS[name]).toBe(SKILL_TARGETS[name]);
  });
});
