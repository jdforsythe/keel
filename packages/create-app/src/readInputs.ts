import { constants, closeSync, existsSync, fstatSync, openSync, readFileSync } from "node:fs";
import { dirname, isAbsolute, join, resolve, sep } from "node:path";
import { MARKER, ancestorKeys } from "@keel/scaffold/create";
import { caselessAt } from "./caselessAt.ts";
import { listFolder } from "./listFolder.ts";
import { realOf } from "./realOf.ts";

/** The text of `.keel-create` at `path` where it is a file: a link is not followed, and one gone since the listing is none. */
const markerText = (path: string): string | undefined => {
  try {
    const fd = openSync(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
    try {
      return fstatSync(fd).isFile() ? readFileSync(fd, "utf8") : undefined;
    } finally {
      closeSync(fd);
    }
  } catch {
    return undefined;
  }
};

/**
 * What `createPlan` reads from the disk for `folder` (k.create-folder Not done: inside the folder, and above it only the
 * files Workspace names): the folder's absolute and real paths, its listing, the Workspace files above it, whether
 * a `.git` is at or above it, and the text of `.keel-create` where it is a file (a link is not followed).
 */
export function readInputs(
  cwd: string,
  folder: string,
): {
  readonly abs: string;
  readonly realPath: string;
  readonly listing: readonly string[];
  readonly ancestors: Readonly<Record<string, string>>;
  readonly gitAbove: boolean;
  readonly caseless: boolean;
  readonly marker: string | undefined;
} {
  const abs = resolve(cwd, folder);
  const depth = resolve(cwd)
    .split(sep)
    .filter((s) => s !== "").length;
  const ancestors: Record<string, string> = {};
  for (const key of ancestorKeys(folder, depth)) {
    const path = isAbsolute(key) ? key : resolve(cwd, key);
    try {
      ancestors[key] = readFileSync(path, "utf8");
    } catch {
      // absent: not a workspace file here
    }
  }
  let gitAbove = false;
  for (let at = abs; ; at = dirname(at)) {
    if (existsSync(join(at, ".git"))) gitAbove = true;
    if (gitAbove || dirname(at) === at) break;
  }
  const here = existsSync(abs);
  // A folder that does not exist yet has no listing, and its name is the one typed: nothing above it is read for it.
  const entries = here ? listFolder(abs) : [];
  const top = entries.filter((p) => !p.slice(0, -1).includes("/")).map((p) => p.replace(/\/$/, ""));
  return {
    abs,
    realPath: here ? realOf(abs) : abs,
    listing: entries,
    ancestors,
    gitAbove,
    caseless: here && caselessAt(abs, top),
    marker: entries.includes(MARKER) ? markerText(join(abs, MARKER)) : undefined,
  };
}
