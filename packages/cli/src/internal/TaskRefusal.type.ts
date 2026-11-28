/** Where an E1209 refusal surfaced: the app module that called `task`, from the refusal's stack. */
export type TaskRefusal = { readonly path?: string; readonly line?: number; readonly col?: number };
