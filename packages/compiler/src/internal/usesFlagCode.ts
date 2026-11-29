import fs from "node:fs";
import path from "node:path";
import type { StyleUsage } from "../types/StyleUsage.ts";

/** A kernel package's build-time flag modules (`src/internal/USES_<NAME>.ts`, or `.js` under `dist/`), and its root. */
const FLAG = /^(.*?)[\\/](?:dist[\\/])?src[\\/]internal[\\/]USES_([A-Z_]+)\.[jt]s$/;
/** The flags each package has. */
const FLAGS: Readonly<Record<string, readonly string[]>> = {
  "@keel/ui": ["BREAKS", "MEDIA", "SCHEME", "MOTION", "ENTER_EXIT", "VIEW"],
  "@keel/router": ["ENTER_EXIT", "VIEW"],
};
const BREAKS: readonly string[] = ["breakBefore", "breakAfter", "breakInside"];
const MOTION: readonly string[] = ["transition", "animate", "enter", "exit"];
const ENTER_EXIT: readonly string[] = ["enter", "exit"];

/** The name in the `package.json` of the package whose root is `dir`, if it has one. */
const nameOf = (dir: string): string | undefined => {
  try {
    const pkg: unknown = JSON.parse(fs.readFileSync(path.join(dir, "package.json"), "utf8"));
    const name: unknown = typeof pkg === "object" && pkg !== null ? Reflect.get(pkg, "name") : undefined;
    return typeof name === "string" ? name : undefined;
  } catch {
    return undefined;
  }
};

/** Whether a set (a look, a `base` set) of the tokens writes one of `keys`. */
const writes = (set: unknown, keys: readonly string[]): boolean =>
  typeof set === "object" && set !== null && keys.some((k) => Reflect.get(set, k) !== undefined);

/**
 * The source a build serves for module `id` when it is one of the `USES_*` flags of `@keel/ui` or `@keel/router`
 * (k.compiler Build): the flag `true` when the app uses what it names, else `false`, so the bundler drops the run-time
 * code it guards. A style usage writes a break prop, `media`, a `Box`'s `scheme`, a motion prop, or `enter` or `exit`;
 * the tokens' looks and `base` sets hold motion props too (`tokens.looks`, `tokens.baseMotion`), and `VIEW` is whether
 * the tokens hold a `view` token (`tokens.view`). Null for any other module.
 */
export function usesFlagCode(
  id: string,
  usages: readonly StyleUsage[],
  tokens?: {
    readonly looks?: Readonly<Record<string, unknown>>;
    readonly view?: boolean;
    readonly baseMotion?: boolean;
  },
): string | null {
  const m = FLAG.exec(id.split("?")[0] ?? id);
  const root = m?.[1];
  const name = m?.[2];
  if (root === undefined || name === undefined) return null;
  const pkg = nameOf(root);
  if (pkg === undefined || FLAGS[pkg]?.includes(name) !== true) return null;
  const written = (keys: readonly string[]): boolean => usages.some((u) => keys.some((k) => Object.hasOwn(u.props, k)));
  const looks = Object.values(tokens?.looks ?? {});
  const used =
    name === "VIEW"
      ? tokens?.view === true
      : name === "MOTION"
        ? written(MOTION) || looks.some((l) => writes(l, MOTION)) || tokens?.baseMotion === true
        : name === "ENTER_EXIT"
          ? written(ENTER_EXIT) || looks.some((l) => writes(l, ENTER_EXIT))
          : written(name === "BREAKS" ? BREAKS : [name.toLowerCase()]);
  return `export const USES_${name} = ${used};\n`;
}
