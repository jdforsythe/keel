// @vitest-environment happy-dom
// A status toast's expiry wait, cancelled before the toast's task runs, settles as the cancellation: no rejection
// reaches the process.
import { render } from "@keel/testing";
import { afterEach, expect, test } from "vitest";
import { Toaster } from "../src/Toaster.ts";
import { page, simCtx } from "./support.ts";

const stray: unknown[] = [];
const hold = (reason: unknown): void => void stray.push(reason);

afterEach(() => {
  process.off("unhandledRejection", hold);
  stray.length = 0;
});

test("a status toast disposed in the render that showed it leaves no unhandled rejection", async () => {
  process.on("unhandledRejection", hold);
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
  t.dispose();
  await new Promise((resolve) => setTimeout(resolve, 20));
  expect(stray).toEqual([]);
});
