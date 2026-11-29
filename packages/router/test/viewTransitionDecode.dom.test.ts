// @vitest-environment happy-dom
// k.head Page transitions: a shared element of the arriving page that is an `img` is decoded, for at most 100 ms,
// before the transition's update resolves. The platform's API is stood in for; happy-dom has none.
import { afterEach, describe, expect, it } from "vitest";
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
const elapsed = async (p: Promise<unknown> | undefined): Promise<number> => {
  const t0 = performance.now();
  await p;
  return performance.now() - t0;
};

describe("a shared image's decode before the transition starts", () => {
  it("the update resolves once the arriving image has decoded", async () => {
    standIn();
    let decodedAt = 0;
    const update = pages(
      () =>
        new Promise((r) =>
          setTimeout(() => {
            decodedAt = performance.now();
            r();
          }, 30),
        ),
    );
    viewTransition(document, update, false);
    await settled;
    expect(decodedAt).toBeGreaterThan(0);
    expect(performance.now()).toBeGreaterThanOrEqual(decodedAt);
  });

  it("an image that never decodes holds the update for 100 ms, no longer", async () => {
    standIn();
    viewTransition(
      document,
      pages(() => new Promise(() => {})),
      false,
    );
    const ms = await elapsed(settled);
    expect(ms).toBeGreaterThanOrEqual(95);
    expect(ms).toBeLessThan(1000);
  });

  it("a decode that fails does not hold the update, and a page with no shared image waits for nothing", async () => {
    standIn();
    viewTransition(
      document,
      pages(() => Promise.reject(new Error("broken"))),
      false,
    );
    expect(await elapsed(settled)).toBeLessThan(90);
    document.body.replaceChildren();
    viewTransition(document, () => undefined, false);
    expect(await settled).toBeUndefined();
  });
});
