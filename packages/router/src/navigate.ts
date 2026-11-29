import { findRouter } from "./internal/findRouter.ts";
import type { Href } from "./types/Href.ts";
import type { NavigateOptions } from "./types/NavigateOptions.ts";

/**
 * Navigate the router rendering the caller (k.router Client): the one whose `App` encloses it, else the only one
 * mounted (an event handler's case); push, or replace the current entry with `replace`. With none or several mounted
 * it does nothing and resolves.
 */
export async function navigate(href: Href, opts?: NavigateOptions): Promise<void> {
  await findRouter()?.navigate(href, opts);
}
