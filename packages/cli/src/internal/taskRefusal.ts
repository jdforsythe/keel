import { relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

/** Where an E1209 refusal surfaced: the app module that called `task`, from the refusal's stack. */
export type TaskRefusal = { readonly path?: string; readonly line?: number; readonly col?: number };

const FRAME = /\(?((?:file:\/\/)?\/[^():]+):(\d+):(\d+)\)?$/;

/**
 * The E1209 refusal a command's evaluation threw (k.task Where it runs), found through `cause` and `errors` (a
 * bundler wraps what a module's evaluation throws), with the first stack frame in the project outside
 * `node_modules`: the module that started the task. Undefined when `e` holds no E1209.
 */
export function taskRefusal(e: unknown, root: string): TaskRefusal | undefined {
  const seen = new Set<unknown>();
  const queue: unknown[] = [e];
  for (let x = queue.shift(); x !== undefined; x = queue.shift()) {
    if (typeof x !== "object" || x === null || seen.has(x)) continue;
    seen.add(x);
    if (Reflect.get(x, "code") === "E1209") return at(Reflect.get(x, "stack"), root);
    queue.push(Reflect.get(x, "cause"));
    const errors: unknown = Reflect.get(x, "errors");
    if (Array.isArray(errors)) queue.push(...errors);
  }
  return undefined;
}

function at(stack: unknown, root: string): TaskRefusal {
  if (typeof stack !== "string") return {};
  for (const line of stack.split("\n").slice(1)) {
    const m = FRAME.exec(line.trim());
    if (m === null) continue;
    const file = (m[1] ?? "").startsWith("file://") ? fileURLToPath(m[1] ?? "") : (m[1] ?? "");
    const rel = relative(root, file.split("?")[0] ?? file);
    if (rel.startsWith("..") || rel.split(sep).includes("node_modules")) continue;
    return { path: rel.split(sep).join("/"), line: Number(m[2]), col: Number(m[3]) };
  }
  return {};
}
