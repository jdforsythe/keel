/**
 * The `view` tokens (k.values, k.head Page transitions): `page` turns on page transitions with its duration and ease
 * and, with `out` and `in`, the keyframes of the old and new page (`back`'s on a move to an earlier entry); `share`
 * morphs shared elements. `duration` names a `motion` token, `ease` an `ease` token, `out` and `in` keyframes.
 */
export type ViewTokens = {
  readonly page?: {
    readonly duration: string;
    readonly ease: string;
    readonly out?: string;
    readonly in?: string;
    readonly back?: { readonly out: string; readonly in: string };
  };
  readonly share?: { readonly duration: string; readonly ease: string };
};
