// k.runtime Motion, the dialog: in Chromium, after the add-person dialog's `open` turns false, focus is on the element
// that opened it and the page takes input while the exit plays.
import { serve } from "@keel/testing/e2e";
import { expect, it } from "vitest";

it("closing the add-person dialog returns focus to its trigger and leaves the page live during the exit", async () => {
  const app = await serve();
  const page = await app.open("/trip");
  await page.fire("trip.addPerson.trigger", { type: "focus" });
  await page.fire("trip.addPerson.trigger", { type: "click" });
  expect((await page.find("trip.addPerson.name")).state.focused).toBe(true);
  await page.fire("trip.addPerson.name", { type: "input", value: "Ana" });
  await page.fire("trip.addPerson.save", { type: "click" });
  expect((await page.find("trip.addPerson.trigger")).state.focused).toBe(true);
  // A click outside the dialog acts at once: the page is not inert while the dialog's exit plays.
  await page.fire("trip.tabs.tab.balances", { type: "click" });
  expect((await page.find("trip.tabs.tab.balances")).state.selected).toBe(true);
  expect(page.problems()).toEqual([]);
});
