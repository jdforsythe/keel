import type { Diag } from "./Diag.ts";

/**
 * The E1577 records a `keel` command holds while it evaluates app code (k.process Stray rejections), from its own process
 * and from the Vite processes it starts (`holdStray` adds; `strayRejections` takes).
 */
export const heldStrays: Diag[] = [];
