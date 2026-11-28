// Child process for appearance-built.test.ts (not a test file). Run with `node` from the repository.
// argv: <document.html> <built script> <page url> <module id>. Runs a built document's script the way a browser does, in a
// realm of its own: a happy-dom `Window` in this process, which holds no other copy of a kernel package (k.realm One copy).
// Then clicks `<m>.pick` and prints one line `APPEARANCE <json>`: `{ before, after, attr }`, the `<m>.theme` text before and
// after the click and `<html>`'s `data-k-theme` after it.
import fs from "node:fs";
import { Window } from "happy-dom";

const [htmlFile, scriptFile, url, m] = process.argv.slice(2);
if (htmlFile === undefined || scriptFile === undefined || url === undefined || m === undefined)
  throw new Error("usage: appearance-built-child <document.html> <script> <url> <module id>");

const window = new Window({ url });
const document = window.document;
document.documentElement.innerHTML = fs
  .readFileSync(htmlFile, "utf8")
  .replace(/^[\s\S]*?<html[^>]*>/, "")
  .replace(/<\/html>[\s\S]*$/, "")
  .replace(/<script[\s\S]*?<\/script>/g, "");
// The built script holds no import or export (one chunk), so it runs as a module body would, top-level await included.
const ran: unknown = window.eval(`(async () => {\n"use strict";\n${fs.readFileSync(scriptFile, "utf8")}\n})()`);
await ran;
const text = (): string => document.getElementById(`${m}.theme`)?.textContent ?? "";
const before = text();
document.getElementById(`${m}.pick`)?.dispatchEvent(new window.MouseEvent("click", { bubbles: true }));
await new Promise((r) => setTimeout(r, 0));
for (let i = 0; i < 50; i++) await Promise.resolve();
const seen = { before, after: text(), attr: document.documentElement.getAttribute("data-k-theme") };
process.stdout.write(`APPEARANCE ${JSON.stringify(seen)}\n`);
await window.happyDOM.close();
process.exit(0);
