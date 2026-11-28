// @vitest-environment happy-dom
// k.task, Hydration "A component that starts a task is an island (k.runtime). While a server renders a document no task runs; after `resume` claims an island, each task its components start runs once, owned by the island's scope."
// k.runtime, Islands and resume "The compiler marks a component instance an island when its subtree has an event handler, an `effect`, a `task` (k.task), or a read of client-writable state; everything else is static HTML and ships no JS."
// Seed 1337 (the property below). Real compiled TSX, real createApp, real resume, as task-hydration.test.ts does; what the sentence means observably is the served document's island root `data-k-island="<route id>"`, its module script, and the resumed task running once.
// ASSUMPTION (spec silent): a component with a `task` and no other dynamic trait still gets `data-k-island` and the generated module script: without them `resume` could never claim it and the task would never run.
import fc from "fast-check";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { type Level, componentsOf, install, resumeBody, serve, settle, staticLayout } from "./resume-app.ts";

const LOG = "keelIsland";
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
});

const MODULE_SCRIPT = /<script[^>]*type=["']module["']/;
const ISLANDS = /data-k-island="([^"]*)"/g;
const islandIds = (text: string): string[] => [...text.matchAll(ISLANDS)].map((m) => m[1] ?? "");

/** A page whose markup is static, starting `count` tasks (none for 0) each logging `id#i` when its work runs. */
const page = (id: string, count: number): string => {
  const tasks = Array.from(
    { length: count },
    (_, i) => `  task(ctx, async () => { globalThis.${LOG}.push(${JSON.stringify(`${id}#${i}`)}) })\n`,
  ).join("");
  return `import { task } from "@keel/reactive";
export default function Page(props, ctx) {
${tasks}  return <div id="${id}.root"><h3>{props.data.title}</h3></div>
}
`;
};

describe("k.task Hydration: a component that starts a task is an island", () => {
  it("a component that starts a task is an island: its document has its `data-k-island` and a module script", async () => {
    const doc = await serve([{ id: "tk.page", source: page("tk", 1), path: "/tk", title: "t" }], "/tk");
    expect(doc.status).toBe(200);
    expect(islandIds(doc.text)).toEqual(["tk.page"]);
    expect(doc.text).toMatch(MODULE_SCRIPT);
  });

  it("the same component without its `task` is no island: no `data-k-island`, no module script", async () => {
    const doc = await serve([{ id: "tk.page", source: page("tk", 0), path: "/tk", title: "t" }], "/tk");
    expect(doc.status).toBe(200);
    expect(islandIds(doc.text)).toEqual([]);
    expect(doc.text).not.toMatch(MODULE_SCRIPT);
  });

  it("a page that starts a task under a static layout is the one island: the layout's route id is no `data-k-island`", async () => {
    const levels: readonly Level[] = [
      { id: "tk.layout", source: staticLayout("tk.layout"), title: "l" },
      { id: "tk.page", source: page("tk", 1), path: "/tk", layout: "tk.layout", title: "t" },
    ];
    const doc = await serve(levels, "/tk");
    expect(doc.status).toBe(200);
    expect(islandIds(doc.text)).toEqual(["tk.page"]);
  });

  it("a layout that starts a task is an island whatever its static page does", async () => {
    const layout = `import { task } from "@keel/reactive";
export default function Layout(props, ctx) {
  task(ctx, async () => { globalThis.${LOG}.push("layout") })
  return <section id="tk.layout.root"><h2>{props.data.title}</h2>{props.children()}</section>
}
`;
    const levels: readonly Level[] = [
      { id: "tk.layout", source: layout, title: "l" },
      { id: "tk.page", source: page("tk", 0), path: "/tk", layout: "tk.layout", title: "t" },
    ];
    const doc = await serve(levels, "/tk");
    expect(doc.status).toBe(200);
    expect(islandIds(doc.text)).toContain("tk.layout");
    expect(islandIds(doc.text)).not.toContain("tk.page");
    expect(doc.text).toMatch(MODULE_SCRIPT);
    expect(works(), "the server ran no task").toEqual([]);
    install(doc);
    resumeBody(componentsOf(levels), "production");
    await settle();
    expect(works()).toEqual(["layout"]);
  });

  it("for any generated number of tasks a page starts, the document holds that page as one island, no task runs while it renders, and each task runs once after `resume`", async () => {
    await fc.assert(
      fc.asyncProperty(fc.integer({ min: 1, max: 4 }), async (count) => {
        Reflect.set(globalThis, LOG, []);
        document.body.innerHTML = "";
        const levels: readonly Level[] = [{ id: "tk.page", source: page("tk", count), path: "/tk", title: "t" }];
        const doc = await serve(levels, "/tk");
        await settle();
        expect(islandIds(doc.text), String(count)).toEqual(["tk.page"]);
        expect(works(), "no task while the server renders").toEqual([]);
        install(doc);
        resumeBody(componentsOf(levels), "production");
        await settle();
        expect(works().sort(), String(count)).toEqual(Array.from({ length: count }, (_, i) => `tk#${i}`).sort());
      }),
      { seed: 1337, numRuns: 6 },
    );
  });
});
