import { readFileSync, realpathSync } from "node:fs";

const real = (path: string): string | undefined => {
  try {
    return realpathSync(path);
  } catch {
    return undefined;
  }
};

/**
 * The `ids.json` text `keel test --e2e` handed over for the project at `dir` (k.derived Readers): the file
 * `KEEL_E2E_IDS` names holds `{ project, ids }`, the derivation of the build the run made, and it answers only for that
 * project's folder. Undefined for any other folder (a copy the test built itself), outside such a run, or for a file
 * that is no such record.
 */
export function handedIds(dir: string): string | undefined {
  const file = process.env.KEEL_E2E_IDS;
  if (file === undefined || file === "") return undefined;
  let v: unknown;
  try {
    v = JSON.parse(readFileSync(file, "utf8"));
  } catch {
    return undefined;
  }
  if (typeof v !== "object" || v === null) return undefined;
  const project: unknown = Reflect.get(v, "project");
  const ids: unknown = Reflect.get(v, "ids");
  if (typeof project !== "string" || typeof ids !== "string") return undefined;
  const at = real(dir);
  return at !== undefined && at === real(project) ? ids : undefined;
}
