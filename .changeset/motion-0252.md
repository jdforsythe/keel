---
"@keel/ui": minor
"@keel/check": minor
"@keel/compiler": minor
"@keel/ctx": minor
"@keel/runtime-dom": minor
"@keel/router": minor
"@keel/server": minor
"@keel/testing": minor
"@keel/cli": minor
---

Motion. Tokens gain `ease`, `opacity`, `shift`, `scale`, `rotate`, `keyframes` and `view`, and a `motion` value may be `{ full, reduced }`. Base elements and `Part` take the style props `opacity`, `shift`, `scale` and `rotate` and the motion props `transition`, `animate`, `enter`, `exit`, `paused` and `share`; the CSS holds their rules, each motion token's reduced value under reduced motion, `@keyframes k-<name>` and the view transition rules. `appearance(ctx)` gains `motion()`, `reduced()` and `set({ motion })` (`data-k-motion`, the `keel-motion` cookie, which a `node` document reads); `frames(ctx, step)` is a frame loop on `task`; host code's `out` gains `frame(step)`. `keel check` reports E1827 (a transition on a layout prop), E1828 (an animation over 5 s with no `paused`), E1829 (a transition that moves under reduced motion) and E1830 (a token flash over 3 a second), E1601 covers `matchMedia`, and E1804 judges text at its opacity at rest; the render check reports E1828 to E1830 too, from each element's classes, and E1831 for one `share` value on two elements; `motionFindings` (`@keel/check`) is the judgement both share. `navigate` and `Link` take `pageTransition`. A build carries the enter and exit runtime only when the app writes `enter` or `exit` (on an element, a `Part` or in a look), the motion classes and `paused` only with a motion prop or a `base` set's, and the page transition, `share` and `pageTransition` only when the tokens hold a `view` token.
