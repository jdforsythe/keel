// @vitest-environment happy-dom
// Spec: k.runtime, clause "A `node` app's page whose only component with page work is a leaf `Clock` that calls `task(ctx, work)` and returns `<Text>` is served with `data-k-island`, a `<script type=\"module\">` and no E1253, and after `resume` `work` has run once; the same leaf calling `effect`, and one whose root is another component, likewise."
// Spec: k.runtime, clause "A route level whose component calls `task(ctx, work)` and returns `null` answers as a throw whose message starts with `E1259` and names the component, and `keel check` reports one E1259 at the component's name."
// Seed 1337 (the property below). Real compiled TSX, real createApp, real resume, through resume-app.ts. The `keel check` half of the E1259 clause is asserted in packages/check/conformance/page-work-E1259.test.ts.
// ASSUMPTION (spec silent): "answers as a throw" is status 500 and, in the app's log, one `diag` whose text holds `E1259` and the component's name; "no E1253" is that `resume` in dev mode throws nothing and logs no console.error; for `effect`, "likewise" is the island and the module script (an effect runs on the server too, so its run count is not asserted).
// ASSUMPTION (spec silent): the leaf is a function declared in the page's own file and used as `<Clock />`.
import fc from "fast-check";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { type Level, componentsOf, install, resumeBody, serve, settle } from "./resume-app.ts";

const LOG = "keelPageWork";
const works = (): string[] => {
  const v: unknown = Reflect.get(globalThis, LOG);
  return Array.isArray(v) ? v.map(String) : [];
};
beforeEach(() => {
  Reflect.set(globalThis, LOG, []);
});
afterEach(() => {
  document.body.innerHTML = "";
  Reflect.deleteProperty(globalThis, LOG);
  vi.restoreAllMocks();
});

const MODULE_SCRIPT = /<script[^>]*type=["']module["']/;
const ISLANDS = /data-k-island="([^"]*)"/g;
const islandIds = (text: string): string[] => [...text.matchAll(ISLANDS)].map((m) => m[1] ?? "");

const WORK = `globalThis.${LOG}.push("work")`;
/** A page file: a leaf `Clock` with `call`, whose root is `<Text>` or another component; the page returns `shell`. */
const source = (call: "task" | "effect", root: "text" | "component", shell: "div" | "clock"): string => {
  const imports = `import { ${call} } from "@keel/reactive";\nimport { Text } from "@keel/ui";\n`;
  const start =
    call === "task" ? `task(ctx, async () => { ${WORK} })` : `effect(() => { globalThis.${LOG}.push("effect") })`;
  const inner = `function Inner() { return <Text>tick</Text> }\n`;
  const leafRoot = root === "text" ? `<Text>tick</Text>` : `<Inner />`;
  const leaf = `function Clock(props, ctx) {\n  ${start}\n  return ${leafRoot}\n}\n`;
  const page =
    shell === "div"
      ? `export default function Page(props, ctx) { return <div id="pw.root"><Clock /></div> }\n`
      : `export default function Page(props, ctx) { return <Clock /> }\n`;
  return `${imports}${root === "component" ? inner : ""}${leaf}${page}`;
};
const level = (src: string): readonly Level[] => [{ id: "pw.page", source: src, path: "/pw", title: "t" }];

describe("k.runtime Page work: a leaf whose only page work is `task` or `effect` makes its route level an island", () => {
  for (const shell of ["div", "clock"] as const) {
    it(`a page (${shell === "div" ? "a div around" : "returning"} the leaf) whose only component with page work is a leaf \`Clock\` that calls \`task(ctx, work)\` and returns \`<Text>\` is served with \`data-k-island\`, a module script and no E1253, and after \`resume\` \`work\` has run once`, async () => {
      const levels = level(source("task", "text", shell));
      const doc = await serve(levels, "/pw");
      expect(doc.status).toBe(200);
      expect(islandIds(doc.text)).toEqual(["pw.page"]);
      expect(doc.text).toMatch(MODULE_SCRIPT);
      expect(works(), "no task while the server renders").toEqual([]);
      const errors = vi.spyOn(console, "error").mockImplementation(() => {});
      install(doc);
      resumeBody(componentsOf(levels), "dev");
      await settle();
      expect(works()).toEqual(["work"]);
      expect(errors.mock.calls.flat().join(" ")).not.toContain("E1253");
    });
  }

  it("the same leaf calling `effect` is served with `data-k-island` and a module script", async () => {
    const doc = await serve(level(source("effect", "text", "div")), "/pw");
    expect(doc.status).toBe(200);
    expect(islandIds(doc.text)).toEqual(["pw.page"]);
    expect(doc.text).toMatch(MODULE_SCRIPT);
  });

  it("a leaf whose root is another component, calling `task`, is served with `data-k-island` and a module script, and its work runs once after `resume`", async () => {
    const levels = level(source("task", "component", "div"));
    const doc = await serve(levels, "/pw");
    expect(doc.status).toBe(200);
    expect(islandIds(doc.text)).toEqual(["pw.page"]);
    expect(doc.text).toMatch(MODULE_SCRIPT);
    install(doc);
    resumeBody(componentsOf(levels), "dev");
    await settle();
    expect(works()).toEqual(["work"]);
  });

  it("for any leaf start (`task` or `effect`), any leaf root and any page shell, the document holds the route level as the one island with a module script", async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.constantFrom<("task" | "effect")[]>("task", "effect"),
        fc.constantFrom<("text" | "component")[]>("text", "component"),
        fc.constantFrom<("div" | "clock")[]>("div", "clock"),
        async (call, root, shell) => {
          const doc = await serve(level(source(call, root, shell)), "/pw");
          expect(doc.status, `${call} ${root} ${shell}`).toBe(200);
          expect(islandIds(doc.text), `${call} ${root} ${shell}`).toEqual(["pw.page"]);
          expect(doc.text).toMatch(MODULE_SCRIPT);
        },
      ),
      { seed: 1337, numRuns: 8 },
    );
  });

  it("a route level whose component calls `task(ctx, work)` and returns `null` answers as a throw whose message starts with `E1259` and names the component", async () => {
    const src = `import { task } from "@keel/reactive";\nexport default function Clock(props, ctx) {\n  task(ctx, async () => {})\n  return null\n}\n`;
    const lines: string[] = [];
    const log = { lines };
    const doc = await serve(level(src), "/pw", { mode: "production", log });
    expect(doc.status).toBe(500);
    const text = log.lines.join("\n");
    expect(text).toContain("E1259");
    expect(text).toContain("Clock");
    expect(text).toContain("starts page work but its route level renders no element");
  });
});
