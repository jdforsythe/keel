import { basename } from "node:path";
import { isRecord } from "./isRecord.ts";

/**
 * The compile's source map of `file` with its one source named by the file's own name, which Vite resolves beside the
 * file, so a frame in the evaluated module maps to the line of the source as written; `null` without a map or with one
 * that does not parse.
 */
export function mapBesideFile(map: string | undefined, file: string): string | null {
  if (map === undefined) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(map);
  } catch {
    return null;
  }
  return isRecord(parsed) ? JSON.stringify({ ...parsed, sources: [basename(file)], sourcesContent: undefined }) : null;
}
