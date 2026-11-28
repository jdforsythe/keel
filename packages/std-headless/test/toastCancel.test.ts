// @vitest-environment happy-dom
// A status toast's expiry wait, cancelled before the toast's task runs, settles as the cancellation: no rejection
// is left for the run's stray-rejection check (T0001, k.failures Run time).
import { render } from "@keel/testing";
import { expect, test } from "vitest";
import { Toaster } from "../src/Toaster.ts";
import { page, shown, simCtx } from "./support.ts";

test("a status toast disposed in the render that showed it leaves no unhandled rejection", () => {
  const t = render(
    page((c) =>
      Toaster(
        {
          id: "tc",
          items: () => [{ id: "a", text: "Saved", tone: "status" }],
          onDismiss: () => {},
          dismiss: "Dismiss",
          duration: 5000,
        },
        c,
      ),
    ),
    { props: {}, ctx: simCtx() },
  );
  expect(shown(t, "tc.toast.a")).toBe(true);
  t.dispose();
});
