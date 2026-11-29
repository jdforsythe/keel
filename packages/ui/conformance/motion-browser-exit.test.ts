// @vitest-environment node
// Spec: k.runtime, clause "In Chromium, with keyframes `fade` (`to: { opacity: '0' }`) and `motion: { slow: '1000ms' }`, an `If` whose branch is `<Box id=\"note\" exit={{ name: 'fade', duration: 'slow', ease: 'out' }}><Text id=\"note.t\">{label.get()}</Text></Box>`, `label` a signal, and an `Input` named `n` in the branch: 100 ms after `when` turns false the `Box` is in the document with `inert`, `data-k-exiting` and no `id` or `name` in its subtree, a write to `label` leaves its text as it was, and 1,100 ms after it is gone; under emulated `prefers-reduced-motion: reduce` it is gone in the commit that turns `when` false."
// k.runtime, Motion (Exit): "each root element of it with `exit` is an exiting element: it gets `inert` and `data-k-exiting`, loses `data-k-entering` and every `id`, `data-k` and `name` in its subtree, and stays until its exit animation ends or is cancelled, or delay plus duration plus one frame has passed."
// Seed: 1337 (no property: one exit, four ends). Method: motion-browser-app.ts (the fixture built once by `keel build`, each case its own host and Chromium).
// The fixture's ids are `m.note` and `m.note.t` (the clause's `note`, `note.t` in module `m`), the `Input` `m.n` named `n` inside the `Box`; `m.toggle` turns `when` false, `m.relabel` writes `label`; "its text" is the `Text` element's, held from before the commit.
// Times are the page's clock (the probe's `now()`), read inside the evaluation and returned with the frames.
// The ends are driven through the exit's own `CSSAnimation`: `finish()` (it ends), `cancel()` (it is cancelled) and `pause()` (it never
// ends, so only the bound removes it). Bounds, each stated: an end or a cancel removes it within 200 ms (a few frames; the bound path
// would take 1000 ms); the bound removes it no earlier than 1000 ms less 16 ms (a frame) and 34 ms for when the class applies, and no
// later than 1000 ms plus 16 ms plus 600 ms of slack for a loaded shared machine; "1,100 ms after it is gone" is asserted with that
// same 600 ms of slack over the clause's 1,100. "In the commit": the click and 50 microtasks in one evaluation, no frame.
import { fixedTime } from "@keel/tooling/test-time";
import type { Page } from "playwright-core";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { cleanup, reasons } from "../../testing/conformance/e2e-support.ts";
import { type Frame, type K, type Run, buildMotion, withPage } from "./motion-browser-app.ts";

let built: { dir: string; run: Run } | undefined;
beforeAll(() => {
  built = buildMotion();
}, fixedTime(600_000));
afterAll(cleanup);

const dirOf = (): string => {
  expect(built?.run.status, reasons(built?.run)).toBe(0);
  return built?.dir ?? "";
};

type Act = "none" | "finish" | "cancel" | "pause" | "relabel";
type Seen = {
  readonly commit: {
    readonly connected: boolean;
    readonly exiting: boolean;
    readonly inert: boolean;
    readonly ids: number;
    readonly dataK: number;
    readonly names: number;
    readonly animations: number;
  };
  readonly named: boolean;
  readonly text: string;
  readonly frames: readonly Frame[];
  readonly connected: boolean;
};

/** Turns `when` false, does `act` to the exit's animation (or writes `label`), then reads each frame until the note is gone. */
const exitWith = (page: Page, act: Act): Promise<Seen> =>
  page.evaluate(async (a: Act) => {
    const k: K = Reflect.get(window, "__k");
    const note = document.getElementById("m.note");
    const noteText = document.getElementById("m.note.t");
    const toggle = document.getElementById("m.toggle");
    const relabel = document.getElementById("m.relabel");
    if (
      note === null ||
      noteText === null ||
      !(toggle instanceof HTMLButtonElement) ||
      !(relabel instanceof HTMLButtonElement)
    )
      throw new Error("no note");
    const named = note.querySelector('[name="n"]') !== null;
    const t0 = k.now();
    toggle.click();
    await k.flush();
    const all = [note, ...Array.from(note.getElementsByTagName("*"))];
    const animations = note.getAnimations();
    const commit = {
      connected: note.isConnected,
      exiting: note.hasAttribute("data-k-exiting"),
      inert: note.inert,
      ids: all.filter((e) => e.id !== "").length,
      dataK: all.filter((e) => e.hasAttribute("data-k")).length,
      names: all.filter((e) => e.hasAttribute("name")).length,
      animations: animations.length,
    };
    const first = animations[0];
    if (a === "finish") first?.finish();
    if (a === "cancel") first?.cancel();
    if (a === "pause") first?.pause();
    if (a === "relabel") {
      relabel.click();
      await k.flush();
    }
    const text = noteText.textContent ?? "";
    const frames = await k.watch(note, t0);
    return { commit, named, text, frames, connected: note.isConnected };
  }, act);

const exitingAtCommit = { connected: true, exiting: true, inert: true, ids: 0, dataK: 0, names: 0 };
const gone = (seen: Seen): number => {
  expect(seen.connected).toBe(false);
  return seen.frames.at(-1)?.t ?? 0;
};

describe("k.runtime Motion in Chromium: an exit's end", () => {
  it(
    "100 ms after `when` turns false the `Box` is in the document with `inert`, `data-k-exiting` and no `id` or `name` in its subtree, a write to `label` leaves its text as it was, and 1,100 ms after it is gone",
    async () => {
      await withPage(dirOf(), "/", {}, async (page) => {
        const seen = await exitWith(page, "relabel");
        expect(seen.named).toBe(true);
        expect(seen.commit).toMatchObject(exitingAtCommit);
        expect(seen.text).toBe("Note");
        const at100 = seen.frames.find((f) => f.t >= 100);
        expect(at100).toMatchObject({ connected: true, exiting: true, inert: true });
        expect(gone(seen)).toBeLessThanOrEqual(1100 + 600);
      });
    },
    fixedTime(60_000),
  );

  it(
    "an exiting element is removed when its exit animation ends",
    async () => {
      await withPage(dirOf(), "/", {}, async (page) => {
        const seen = await exitWith(page, "finish");
        expect(seen.commit).toMatchObject({ ...exitingAtCommit, animations: 1 });
        expect(gone(seen)).toBeLessThanOrEqual(200);
      });
    },
    fixedTime(60_000),
  );

  it(
    "an exiting element is removed when its exit animation is cancelled",
    async () => {
      await withPage(dirOf(), "/", {}, async (page) => {
        const seen = await exitWith(page, "cancel");
        expect(seen.commit).toMatchObject({ ...exitingAtCommit, animations: 1 });
        expect(gone(seen)).toBeLessThanOrEqual(200);
      });
    },
    fixedTime(60_000),
  );

  it(
    "an exiting element whose animation never ends is removed once delay plus duration plus one frame has passed",
    async () => {
      await withPage(dirOf(), "/", {}, async (page) => {
        const seen = await exitWith(page, "pause");
        expect(seen.commit).toMatchObject({ ...exitingAtCommit, animations: 1 });
        const t = gone(seen);
        expect(t).toBeGreaterThanOrEqual(1000 - 16 - 34);
        expect(t).toBeLessThanOrEqual(1000 + 16 + 600);
      });
    },
    fixedTime(60_000),
  );

  it(
    "under emulated `prefers-reduced-motion: reduce` it is gone in the commit that turns `when` false",
    async () => {
      await withPage(dirOf(), "/", { reducedMotion: "reduce" }, async (page) => {
        const seen = await exitWith(page, "none");
        expect(seen.commit.connected).toBe(false);
      });
    },
    fixedTime(60_000),
  );
});
