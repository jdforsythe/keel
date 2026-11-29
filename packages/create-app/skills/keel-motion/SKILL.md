---
name: keel-motion
description: "Motion in a Keel app: motion tokens (motion, ease, opacity, shift, scale, rotate, keyframes, view), transition, animate, paused, enter and exit, stagger, the dialog's exit, page transitions and share, reduced motion, appearance(ctx).reduced(), frames(ctx, step), out.frame; E1827, E1828, E1829, E1830, E1831, E1601"
---

# Motion

Rules: `keel docs k.motion` (tokens, `animate`, checks, reduced motion); `k.aria` Motion (`transition`, `paused`), `k.runtime` Motion (enter, exit), `k.head` (page transitions).

One way per need:
- A value that changes (hover, press, a state, a bound prop, a theme): `transition`, compositor or paint props only.
- A movement while shown (a spinner, a pulse): `animate` with a `keyframes` token. Scroll progress: `animate` with `timeline: 'scroll'`, or `'view'` and `range`.
- Content an `If`, `For` or `Match` inserts or removes: `enter` and `exit`; `stagger` spaces a `For`'s new rows.
- Between pages: a `view.page` token; `share="<value>"` on the element that flies between them; `navigate(href, { transition: false })` cuts one, `true` runs one where the page stays.
- A default for every button: `base.button` holding `transition` or `animate`. A named style: a look holding any of the four.
- Canvas, a drag, a counter: `frames(ctx, step)`; in host code `out.frame(step)`.

Tokens name everything; a value never holds CSS:

```ts
import { defineTokens } from "@keel/ui/tokens";
import { brandTokens } from "@keel/ui/brand";

export const tokens = defineTokens({
  ...brandTokens,
  motion: { ...brandTokens.motion, quick: "160ms", base: { full: "240ms", reduced: "150ms" }, slow: "900ms" },
  ease: { out: "cubic-bezier(0.2, 0, 0, 1)", even: "linear" },
  opacity: { clear: "0" },
  shift: { down: "0 12px" },
  scale: { press: "0.97" },
  rotate: { turn: "1turn" },
  keyframes: {
    fade: { from: { opacity: "clear" } },
    fadeOut: { to: { opacity: "clear" } },
    rise: { from: { opacity: "clear", shift: "down" }, reduced: "fade" },
    spin: { to: { rotate: "turn" } },
  },
  view: { page: { duration: "base", ease: "out", out: "fadeOut", in: "fade" } },
  base: {
    ...brandTokens.base,
    button: {
      ...brandTokens.base.button,
      transition: { props: ["bg", "scale"], duration: "quick", ease: "out" },
      states: { active: { scale: "press" } },
    },
  },
});
```

A spinner over 5 s needs its pause, bound to a signal:

```tsx
import { signal } from "@keel/reactive";
import { type Infer, s } from "@keel/schema";
import { Box, Button } from "@keel/ui";

export const Props = s.object({ id: s.string() });

export default function Loading(props: Infer<typeof Props>) {
  const stopped = signal(false);
  return (
    <Box id={`${props.id}.loading`} direction="row" gap="2">
      <Box
        id={`${props.id}.mark`}
        w="2"
        h="2"
        animate={{ name: "spin", duration: "slow", ease: "even", iterations: "infinite" }}
        paused={stopped}
      />
      <Button id={`${props.id}.pause`} onClick={() => stopped.set(!stopped.get())}>
        {stopped.get() ? "Play" : "Pause"}
      </Button>
    </Box>
  );
}
```

**The dialog.** A `Part role="dialog"` with `exit`: when `open` turns false, `close()` runs in that commit, focus goes back to the element that opened it, and the closed dialog stays shown, `inert`, while the exit plays (at most delay plus duration plus one frame). `enter` plays after `showModal()`.

```tsx
import { signal } from "@keel/reactive";
import { type Infer, s } from "@keel/schema";
import { Box, Button, Heading } from "@keel/ui";
import { Part } from "@keel/ui/aria";

export const Props = s.object({ id: s.string() });

export default function Confirm(props: Infer<typeof Props>) {
  const open = signal(false);
  return (
    <Box id={`${props.id}.box`} direction="column" gap="2">
      <Button id={`${props.id}.remove`} onClick={() => open.set(true)}>
        Remove
      </Button>
      <Part
        id={`${props.id}.confirm`}
        role="dialog"
        labelledBy={`${props.id}.title`}
        open={open}
        onDismiss={() => open.set(false)}
        enter={{ name: "rise", duration: "base", ease: "out" }}
        exit={{ name: "fadeOut", duration: "quick", ease: "out" }}
        children={() => [
          <Heading id={`${props.id}.title`} level={2}>
            Remove this item?
          </Heading>,
          <Button id={`${props.id}.keep`} onClick={() => open.set(false)}>
            Keep it
          </Button>,
        ]}
      />
    </Box>
  );
}
```

**Reduced motion** is the platform's `prefers-reduced-motion: reduce` or the visitor's `appearance(ctx).set({ motion: 'reduce' })` (`'system'` undoes it; nothing turns motion back on). Under it each `motion` token is its `reduced` (`0ms` for one value), keyframes play their `reduced` form (opacity, color, shadow) or none, an exit with nothing to play removes at once, and a page transition is a cut. `frames` keeps running: `step(dt, reduced)` gets `reduced`, so show the end state at once. In code read `appearance(ctx).reduced()`, a reactive boolean.

**Tests.** No animation runs in the harness or under `simulate`: enter sets nothing and exit removes in the commit, so a test never sleeps. `frames` steps each 16 ms of `ctx.clock`.

**Codes, and what to write instead.**
- E1827 `transition` on a layout prop (`w`, `h`, `p`, `gap`, `fontSize`): animate `shift` or `scale`.
- E1828 an animation over 5 s with no pause: `paused={signal}` and a control that sets it.
- E1829 a moving transition whose duration's `reduced` is above `0ms`: give that duration `reduced: "0ms"`, or a single value.
- E1830 a flash over 3 a second: slow the duration to the ms the message names, or `direction: "alternate"`.
- E1831 one `share` value on two elements: one per element (`` share={`recipe.${id}`} ``).
- E1601 `requestAnimationFrame`: `frames(ctx, step)`, or `out.frame(step)` in host code; `matchMedia`: `appearance(ctx).reduced()`, else a breakpoint style prop.
