/** A static import of `effect` or `task` (possibly renamed) from `@keel/reactive`: the local names it binds. */
const IMPORT = /import\s*\{([^}]*)\}\s*from\s*["']@keel\/reactive["']/g;

/**
 * `counts.pageWork` of `keel build`'s summary (k.runtime Page work): the number of app files that call `effect` or
 * `task`, each imported from `@keel/reactive`, so the author sees how many components make their level an island.
 * A file is counted once however many calls it holds.
 */
export function pageWorkCount(files: readonly { readonly path: string; readonly source: string }[]): number {
  let n = 0;
  for (const f of files) {
    const names: string[] = [];
    for (const m of f.source.matchAll(IMPORT))
      for (const spec of (m[1] ?? "").split(",")) {
        const [imported = "", local = imported] = spec.trim().split(/\s+as\s+/);
        if (imported === "effect" || imported === "task") names.push(local.trim());
      }
    if (names.some((name) => new RegExp(`(?<![\\w$.])${name.replace(/\$/g, "\\$")}\\s*\\(`).test(f.source))) n++;
  }
  return n;
}
