// Child process for hosting-peer-binding.test.ts (not a test file). Run with `node` from the repository.
// argv: <index.html> <entry script> <page origin>. Runs the built client entry the way a browser does, in a realm of its own:
// a happy-dom `Window` in this process, which holds no other copy of a kernel package (k.realm One copy). The window's
// `fetch` is a recorder answering 200 `{}`. Prints one line `PEER-SEEN <json>`: the requests the entry made, `{ url, credentials }`.
import fs from "node:fs";
import { Window } from "happy-dom";

const [htmlFile, entryFile, origin] = process.argv.slice(2);
if (htmlFile === undefined || entryFile === undefined || origin === undefined)
  throw new Error("usage: peer-bundle-child <index.html> <entry> <origin>");

const html = fs.readFileSync(htmlFile, "utf8");
const tags = html.match(/<meta\b[^>]*name="keel-peer"[^>]*>/g) ?? [];
const window = new Window({ url: origin });
window.document.head.innerHTML = tags.join("");
window.document.body.innerHTML = '<div id="app"></div>';
const seen: { url: string; credentials: string | undefined }[] = [];
const Req = window.Request;
const Res = window.Response;
const recorder = async (...args: ConstructorParameters<typeof Req>): Promise<unknown> => {
  const req = new Req(...args);
  seen.push({ url: req.url, credentials: args[1]?.credentials ?? req.credentials });
  return new Res("{}", { status: 200, headers: { "content-type": "application/json" } });
};
Reflect.set(window, "fetch", recorder);
// The bundle is one self-contained script; evaluating it in the window is what the browser does with the `<script type="module">`.
window.eval(fs.readFileSync(entryFile, "utf8"));
for (let i = 0; i < 200 && seen.length === 0; i++) await Promise.resolve();
process.stdout.write(`PEER-SEEN ${JSON.stringify(seen)}\n`);
await window.happyDOM.close();
process.exit(0);
