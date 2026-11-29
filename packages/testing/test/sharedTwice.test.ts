// @vitest-environment happy-dom
// E1831 (k.head Page transitions): one `share` value on two elements of a render.
import { describe, expect, it } from "vitest";
import { sharedTwice } from "../src/internal/sharedTwice.ts";

const root = (html: string): Element => {
  const el = document.createElement("div");
  el.innerHTML = html;
  return el;
};

describe("sharedTwice", () => {
  it("throws E1831 for the first value held twice, naming both ids", () => {
    const r = root('<p id="a" data-k-share="x"></p><p id="b" data-k-share="y"></p><p id="c" data-k-share="x"></p>');
    expect(() => sharedTwice(r)).toThrow(/E1831 share "x" on two elements: a, c/);
  });

  it("passes distinct values", () => {
    expect(() => sharedTwice(root('<p id="a" data-k-share="x"></p><p id="b" data-k-share="y"></p>'))).not.toThrow();
  });
});
