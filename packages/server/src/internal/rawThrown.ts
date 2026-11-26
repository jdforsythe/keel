/**
 * What a render unit's component threw, by the `keel.unexpected` it rethrows as (`renderUnit`): the log reads the
 * thrown value itself for its text and frames (`renderDiags`), while the render goes on with the KeelError.
 */
export const rawThrown = new WeakMap<object, unknown>();
