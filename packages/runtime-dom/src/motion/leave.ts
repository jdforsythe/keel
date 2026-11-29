import { motionHook } from "../internal/motionHook.ts";

/** Run `commit`, a navigation's swap of pages (k.router), with no `exit` playing in the page it leaves (k.runtime Motion). */
export function leave<T>(commit: () => T): T {
  motionHook.leaving++;
  try {
    return commit();
  } finally {
    motionHook.leaving--;
  }
}
