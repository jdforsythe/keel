import { renderRoute } from "@keel/testing";
import { appearance } from "@keel/ui";
import { compileStyles } from "@keel/ui/css";
import { afterEach, expect, it } from "vitest";
import { routes } from "../modules/app/routes.ts";
import { routes as tripRoutes } from "../modules/trip/routes.ts";
import { trip } from "../modules/trip/trip.ts";
import { tokens } from "../tokens.ts";

const base = trip.snapshot();
afterEach(() => trip.restore(base));

it("a visitor who ticks Reduce motion gets reduced motion, and unticking gives the platform's back", async () => {
  const page = await renderRoute("app.start", { routes, params: {} });
  expect(appearance(page.ctx).reduced()).toBe(false);
  await page.fire("app.start.motion", { type: "click" });
  expect(page.find("app.start.motion").state.checked).toBe(true);
  expect(appearance(page.ctx).reduced()).toBe(true);
  await page.fire("app.start.motion", { type: "click" });
  expect(appearance(page.ctx).motion()).toBe("system");
  page.dispose();
});

it("the add-person dialog closes in the commit and new people show at once: a test never waits for motion", async () => {
  const page = await renderRoute("trip.show", { routes: tripRoutes, params: {} });
  await page.fire("trip.addPerson.trigger", { type: "focus" });
  await page.fire("trip.addPerson.trigger", { type: "click" });
  expect(page.find("trip.addPerson.name").state.focused).toBe(true);
  await page.fire("trip.addPerson.name", { type: "input", value: "Ana" });
  await page.fire("trip.addPerson.save", { type: "click" });
  expect(page.find("trip.addPerson.trigger").state.focused).toBe(true);
  expect(trip.get("people").map((p) => p.name)).toEqual(["Ana"]);
  page.dispose();
});

it("the stylesheet holds the rows' rise, its reduced fade and the page crossfade", () => {
  const { css } = compileStyles({ tokens, usages: [] });
  expect(css).toContain("@keyframes k-rise");
  expect(css).toContain("--k-keyframes-rise:k-fade");
  expect(css).toContain("@view-transition");
  expect(css).toContain(".k-button{transition:background-color var(--k-motion-quick) var(--k-ease-out),scale");
});
