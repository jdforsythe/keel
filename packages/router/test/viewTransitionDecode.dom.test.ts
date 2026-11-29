// @vitest-environment happy-dom
// k.head Page transitions: a shared element of the arriving page that is an `img` is decoded, for at most 100 ms,
// before the transition's update resolves. The platform's API is stood in for; happy-dom has none.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { viewTransition } from "../src/internal/viewTransition.ts";

let settled: Promise<unknown> | undefined;
const standIn = (): void => {
  Reflect.defineProperty(document, "startViewTransition", {
    configurable: true,
    value(update: () => Promise<void> | undefined) {
      settled = Promise.resolve(update());
      return { finished: settled };
    },
  });
};
afterEach(() => {
  Reflect.deleteProperty(document, "startViewTransition");
  document.body.replaceChildren();
  settled = undefined;
});

/** An old page whose `hero` element is in the viewport, and an update that puts in an image with `decode`. */
function pages(decode: () => Promise<void>): () => void {
  const old = document.createElement("div");
  old.setAttribute("data-k-share", "hero");
  old.getBoundingClientRect = () => DOMRect.fromRect({ x: 0, y: 0, width: 10, height: 10 });
  document.body.append(old);
  return () => {
    const img = document.createElement("img");
    img.setAttribute("data-k-share", "hero");
    img.decode = decode;
    old.replaceWith(img);
  };
}
/** Whether `settled` has resolved, after the microtasks queued so far have run. */
const resolved = async (): Promise<boolean> => {
  let done = false;
  void settled?.then(() => {
    done = true;
  });
  for (let i = 0; i < 5; i++) await Promise.resolve();
  return done;
};

describe("a shared image's decode before the transition starts", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("the update resolves once the arriving image has decoded, not before", async () => {
    standIn();
    let decode = (): void => {};
    viewTransition(
      document,
      pages(
        () =>
          new Promise<void>((r) => {
            decode = () => r();
          }),
      ),
      false,
    );
    expect(await resolved()).toBe(false);
    decode();
    expect(await resolved()).toBe(true);
  });

  it("an image that never decodes holds the update for 100 ms, no longer", async () => {
    standIn();
    viewTransition(
      document,
      pages(() => new Promise(() => {})),
      false,
    );
    vi.advanceTimersByTime(99);
    expect(await resolved()).toBe(false);
    vi.advanceTimersByTime(1);
    expect(await resolved()).toBe(true);
  });

  it("a decode that fails does not hold the update, and a page with no shared image waits for nothing", async () => {
    standIn();
    viewTransition(
      document,
      pages(() => Promise.reject(new Error("broken"))),
      false,
    );
    expect(await resolved()).toBe(true);
    document.body.replaceChildren();
    viewTransition(document, () => undefined, false);
    expect(await settled).toBeUndefined();
  });
});
