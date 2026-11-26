/**
 * A callback whose promise the kernel owns (k.errors Floating promises): an expression body of any type and an `async`
 * one both fit, and a returned promise's rejection reaches the nearest Boundary.
 */
export type Handler<A extends unknown[] = []> = ((...args: A) => void) | ((...args: A) => Promise<void>);
