/** One frame past an animation's end: the bound on waiting for a `finished` that may never come (a hidden tab). */
const FRAME_MS = 16;

/** Where `a` ends, in ms from its start (delay plus its active duration), when its timing gives a number. */
const endOf = (a: Animation): number => {
  const end = a.effect?.getComputedTiming().endTime;
  return typeof end === "number" && Number.isFinite(end) ? end : 0;
};

/**
 * Set `attr` on `el` and call `done` once, when every animation that setting started has finished or been cancelled,
 * or when delay plus duration plus one frame has passed, whichever is first (k.runtime Motion); with none started,
 * or all of 0 ms, `done` runs at once. Animations running before (an `animate`, a transition) are not waited for.
 * `getAnimations` flushes style, so a rule the attribute turns on has started by the time it answers.
 */
export function play(el: Element, attr: string, done: () => void): void {
  const before = new Set(el.getAnimations());
  el.setAttribute(attr, "");
  const started = el.getAnimations().filter((a) => !before.has(a));
  const bound = Math.max(0, ...started.map(endOf));
  if (started.length === 0 || bound === 0) {
    done();
    return;
  }
  const w = el.ownerDocument.defaultView;
  let ended = false;
  const end = (): void => {
    if (ended) return;
    ended = true;
    if (timer !== undefined) w?.clearTimeout(timer);
    done();
  };
  // `end` runs no sooner than a later turn, once `timer` holds its id.
  const timer = w?.setTimeout(end, bound + FRAME_MS);
  // `finished` rejects when an animation is cancelled; either way it has ended.
  void Promise.allSettled(started.map((a) => a.finished)).then(end);
}
