// @vitest-environment happy-dom
// Spec: k.task, clause "After a server renders a component that calls `task(ctx, work)` and `resume` claims its island, `work` has been called exactly once, and `owner()` in it before the first `await` is the island's component scope."
// Seed 1337 (no generated inputs besides the title). Real compiled TSX, real createApp, real resume, as the k.resume suite does; the page's `work` records into `globalThis.keelHydration`, a log this file sets before each case.
// ASSUMPTION (spec silent): "the island's component scope" is the `owner()` the page component's own body saw, read before it calls `task`.
// Time: no timers; a macrotask turn is awaited with settled promise chains (`settle`).
import fc from "fast-check";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { type Level, componentsOf, install, resumeBody, serve, settle } from "./resume-app.ts";

type Entry = { at: string; owner: unknown };
const LOG = "keelHydration";
const log = (): Entry[] => {
  const v: unknown = Reflect.get(globalThis, LOG);
  if (!Array.isArray(v)) throw new Error("fixture: no log");
  return v.flatMap((e: unknown) =>
    typeof e === "object" && e !== null ? [{ at: String(Reflect.get(e, "at")), owner: Reflect.get(e, "owner") }] : [],
  );
};
beforeEach(() => {
  Reflect.set(globalThis, LOG, []);
});
afterEach(() => {
  document.body.innerHTML = "";
  Reflect.deleteProperty(globalThis, LOG);
});

const PAGE = `import { owner, task } from "@keel/reactive";
export default function Page(props, ctx) {
  globalThis.${LOG}.push({ at: "render", owner: owner() });
  task(ctx, async () => {
    globalThis.${LOG}.push({ at: "work", owner: owner() });
    await Promise.resolve();
  });
  return <div id="tk.root"><h3>{props.data.title}</h3></div>
}
`;
const LEVELS = (title: string): readonly Level[] => [{ id: "tk.page", source: PAGE, path: "/tk", title }];

describe("k.task Hydration: a server render runs no task, `resume` runs each once", () => {
  it("after a server renders a component that calls `task(ctx, work)` and `resume` claims its island, `work` has been called exactly once, and `owner()` in it before the first `await` is the island's component scope", async () => {
    const levels = LEVELS("t");
    const doc = await serve(levels, "/tk");
    expect(doc.status).toBe(200);
    await settle();
    expect(
      log().filter((e) => e.at === "work"),
      "the server runs no task",
    ).toEqual([]);
    Reflect.set(globalThis, LOG, []);
    install(doc);
    resumeBody(componentsOf(levels), "production");
    await settle();
    const entries = log();
    expect(entries.filter((e) => e.at === "work")).toHaveLength(1);
    const render = entries.find((e) => e.at === "render");
    const work = entries.find((e) => e.at === "work");
    expect(render?.owner).toBeDefined();
    expect(work?.owner).toBe(render?.owner);
    await settle();
    expect(
      log().filter((e) => e.at === "work"),
      "once, not again",
    ).toHaveLength(1);
  });
});

describe("k.task Hydration: any title", () => {
  it("for each generated title the served document's task has not run and the resumed island's has run once", async () => {
    await fc.assert(
      fc.asyncProperty(fc.stringMatching(/^[a-z]{1,8}$/), async (title) => {
        Reflect.set(globalThis, LOG, []);
        document.body.innerHTML = "";
        const levels = LEVELS(title);
        const doc = await serve(levels, "/tk");
        await settle();
        expect(log().filter((e) => e.at === "work")).toEqual([]);
        install(doc);
        resumeBody(componentsOf(levels), "production");
        await settle();
        expect(
          log().filter((e) => e.at === "work"),
          title,
        ).toHaveLength(1);
      }),
      { seed: 1337, numRuns: 6 },
    );
  });
});
