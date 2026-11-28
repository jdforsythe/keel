import type { Ctx } from "@keel/ctx";
import { scope, task } from "@keel/reactive";
import { mountRequests } from "@keel/router/internal";
import { getCurrent, onOpenUrl } from "@tauri-apps/plugin-deep-link";
import { openUrl } from "@tauri-apps/plugin-opener";

/**
 * Lets a Tauri shell's pages reach the identity mount (k.return), which a shell build's generated entry calls before
 * it starts the router, with or without an identity source: without `mount` only page links are delivered (k.links). Navigations under `mount` (`identity.ts`'s default export, the
 * only mount read) go through `ctx.net` as mount requests. The external browser is the default browser (`@tauri-apps/plugin-opener`), opened on `origin`, the
 * build's `KEEL_ORIGIN`, for a root-relative URL (with no `origin` there is no mount and no such URL). The shell reports its launch to the router once, when
 * `@tauri-apps/plugin-deep-link` `getCurrent` settles (k.links Launch): its URLs as the launch links, `null` as no
 * link, a rejection as a failed read. Return links that arrive while running (`onOpenUrl`) are listened for after the
 * report and go to the router's intake, which sorts each by its path (k.links). The launch links are taken once: the
 * first `onOpenUrl` that repeats them is dropped.
 */
export function shellMount(
  ctx: Ctx,
  opts: {
    readonly id: string;
    readonly origin?: URL;
    readonly mount?: { readonly path: string; readonly links: readonly string[] };
  },
): void {
  const origin = opts.origin?.origin;
  // The shell's own scope, nested in its caller's (the entry's module root), owns its launch report and each return
  // link: a failure is the ctx's `error` event. Called while no scope runs, it raises E1208.
  const own = scope(() => undefined);
  const { link, launch } = mountRequests(ctx, {
    id: opts.id,
    origin,
    mounts: opts.mount === undefined ? [] : [opts.mount],
    open: (url) => {
      if (URL.canParse(url, origin)) void openUrl(new URL(url, origin).href).catch(() => undefined);
    },
  });
  void getCurrent()
    .then(
      (at) => at ?? [],
      () => null,
    )
    .then((at) => {
      let repeat = at?.join("\n");
      own.run(() => task(ctx, () => launch(at)));
      return onOpenUrl((urls) => {
        const again = urls.join("\n") === repeat;
        repeat = undefined;
        if (!again) for (const url of urls) own.run(() => task(ctx, () => link(url)));
      });
    })
    .catch(() => undefined);
}
