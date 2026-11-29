/**
 * A `motion` token's value (k.values): one duration, which is `0ms` under reduced motion, or `{ full, reduced }`,
 * the duration under reduced motion given (k.compiler Motion CSS).
 */
export type MotionValue = string | { readonly full: string; readonly reduced: string };
