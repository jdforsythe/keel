// @vitest-environment happy-dom
// Spec: k.runtime, clause "In the harness, an `If` whose branch is a `Box id=\"note\"` with `exit` gives, once `fire` that sets `when` false resolves, `find('note')` throwing E1705, with no clock moved; with `enter`, the inserted `Box` has no `data-k-entering`."
// Spec: k.head, clause "Two elements rendered with `share=\"hero\"` in one `render` give one E1831 with message `share \"hero\" on two elements: <first id>, <second id>; give each its own value`; one gives none."
// Seed: 1337 (property over the share value's form).
// "With `enter`, the inserted `Box` has no `data-k-entering`" is untestable through the harness: `find(id)` returns no attributes and E1701 refuses a DOM query in a test, so no case is written for it.
// Assumed: a component takes `exit` and `share` as props of `Box`; the toggling is a `Button` whose click sets a signal.
import { signal } from "@keel/reactive";
import { If } from "@keel/runtime-dom";
import { s } from "@keel/schema";
import { render } from "@keel/testing";
import { Box, Button } from "@keel/ui";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { SEED, codeOf, messageOf, simCtx, thrown } from "./fixtures.ts";

const toggler = (withExit: boolean) =>
  Object.assign(
    () => {
      const when = signal(true);
      const note = () =>
        withExit
          ? Box({ id: "note", exit: { name: "fade", duration: "slow", ease: "out" }, children: "n" })
          : Box({ id: "note", children: "n" });
      return Box({
        id: "root",
        children: () => [
          Button({ id: "off", onClick: () => when.set(false), children: "off" }),
          If({
            get when() {
              return when.get();
            },
            children: note,
            fallback: () => document.createTextNode(""),
          }),
        ],
      });
    },
    { Props: s.object({}) },
  );

const twoShares = (a: string, b: string) =>
  Object.assign(
    () =>
      Box({
        id: "root",
        children: () => [Box({ id: "first", share: a, children: "a" }), Box({ id: "second", share: b, children: "b" })],
      }),
    { Props: s.object({}) },
  );
const oneShare = Object.assign(
  () => Box({ id: "root", children: () => [Box({ id: "first", share: "hero", children: "a" })] }),
  {
    Props: s.object({}),
  },
);

describe("k.runtime Motion: exit in the harness", () => {
  it("once `fire` that sets `when` false resolves, `find('note')` throws E1705, with no clock moved", async () => {
    const ctx = simCtx();
    const before = ctx.clock.now();
    const t = render(toggler(true), { props: {}, ctx });
    expect(t.find("note").text).toBe("n");
    await t.fire("off", { type: "click" });
    expect(codeOf(await thrown(() => t.find("note")))).toBe("E1705");
    expect(ctx.clock.now()).toBe(before);
    t.dispose();
  });
});

describe("k.head Page transitions: E1831", () => {
  it('two elements rendered with `share="hero"` give one E1831 `share "hero" on two elements: first, second; give each its own value`', async () => {
    const e = await thrown(() => render(twoShares("hero", "hero"), { props: {}, ctx: simCtx() }));
    expect(codeOf(e)).toBe("E1831");
    expect(messageOf(e)).toContain('share "hero" on two elements: first, second; give each its own value');
  });

  it('one element with `share="hero"` gives none', async () => {
    const t = render(oneShare, { props: {}, ctx: simCtx() });
    t.dispose();
  });

  it("two elements with different values give none, and the same value on both is E1831, for any value of the form (property)", async () => {
    const value = fc.stringMatching(/^[a-z][A-Za-z0-9.-]{0,20}$/);
    await fc.assert(
      fc.asyncProperty(value, value, async (a, b) => {
        const e = await thrown(() => render(twoShares(a, b), { props: {}, ctx: simCtx() }));
        if (a === b) expect(codeOf(e)).toBe("E1831");
        else expect(e).toBeUndefined();
      }),
      { seed: SEED, numRuns: 30 },
    );
  });
});
