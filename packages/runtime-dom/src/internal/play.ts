/**
 * Set `attr` on `el` and call `done` once every animation that setting started has finished or been cancelled
 * (k.runtime Motion); with none, `done` runs at once. Animations running before (an `animate`, a transition) are not
 * waited for. `getAnimations` flushes style, so a rule that the attribute turns on has started by the time it answers.
 */
export function play(el: Element, attr: string, done: () => void): void {
  const before = new Set(el.getAnimations());
  el.setAttribute(attr, "");
  const started = el.getAnimations().filter((a) => !before.has(a));
  if (started.length === 0) {
    done();
    return;
  }
  // `finished` rejects when an animation is cancelled; either way it has ended.
  void Promise.allSettled(started.map((a) => a.finished)).then(done);
}
