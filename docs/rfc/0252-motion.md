# RFC 0252: motion, and less of it for a visitor who asks

Status: accepted by the orchestrator on 2026-11-26 (ADR-0288), to be confirmed by the operator. Builds on RFC 0243 (`lane-r-look`) and RFC 0249 (`lane-r-themes`, this lane's base), and on RFC 0245's `task` (`lane-server-up`). Amends k.values, k.aria, k.runtime, k.head, k.router, k.compiler, k.ctx, k.host-code, k.ui and the glossary. From the plan's D203 (checkpoint 181).

Personas: A5 the designer first; A2 the product engineer; A1 with a static site; L1 and L2, a library's animated components and a drawn chart; A6, who answers for WCAG 2.2.2, 2.3.1 and 2.3.3; A7, whose tests never sleep. App kinds K1 (a content site with page transitions and no script), K2 (a storefront: a cart button, a confirm dialog, product images that fly to their page), K5 (a live board whose rows enter), K8 (a field app on a slow phone, where layout animation hurts most).

## Decisions
- D1 (D203): one model with three parts a designer holds in their head. **Tokens say how things move** (durations, easings, distances, keyframes, the page transition). **Elements say which props move and when** (`transition`, `animate`, `enter`, `exit`, `share`). **Reduced motion is a condition, as dark is**: every motion value has a reduced value, `0ms` unless the designer gives another, and every keyframes token has a reduced form, none unless the designer names one.
- D2: transform is four style props over four new groups: `opacity`, `shift` (`translate`, an x and y pair), `scale` (one number or an x and y pair) and `rotate`. Easings are an `ease` group with a positive grammar (`cubic-bezier()`, `linear()`, `steps()` and the five keywords). A `motion` value may be `{ full, reduced }`.
- D3: `transition={{ props, duration, ease, delay? }}` lists what animates. Compositor props (`opacity`, `shift`, `scale`, `rotate`) and paint props (`bg`, `fg`, `shadow`, `radius`, `border` as its color) may transition. Layout props (`p`, `m`, `gap`, `w`, `h`, `fontSize`, `weight`, `font`) are refused, a type error and E1827: each frame lays out the page, which a K8 phone shows as stutter, and under reduced motion the change is a cut anyway. A default transition is a `base` or `look` set holding `transition`; a calm theme re-values the tokens it names.
- D4: keyframes are tokens: 1 to 12 frames over the animatable props, naming tokens only, compiled once to `@keyframes k-<name>`; a library's are `<id>.<name>`. `animate={{ name, duration, ease, delay?, iterations?, direction?, fill? }}` plays them; `timeline: 'scroll' | 'view'` with a `range` drives them by scrolling instead of time. `paused`, a signal, is the pause control.
- D5: the animation name is a custom property (`--k-keyframes-<name>`), re-valued under reduced motion to the reduced form's name or `none`. So reduced motion is one more block of custom properties, as a scheme is, and changes no class.
- D6: enter and exit by name. `enter` plays when an op inserts the element after the first render; `exit` keeps a removed root element in place, inert and id-less, until its animation ends. Its scope is disposed at once, as today, so the reactive graph never sees a half-alive branch. No animation runs in the harness or under `simulate`: enter is skipped and exit removes in the commit, so tests are deterministic with no sleep and no clock.
- D7: page transitions through the router on the View Transitions API when the tokens hold `view.page`; `share="<value>"` names a shared element. A cut where the API is missing, under reduced motion and in the harness. A static page gets the cross-document transition from CSS alone.
- D8: reduced motion is the platform's `prefers-reduced-motion: reduce` or the visitor's own choice in the app, `appearance(ctx).set({ motion: 'reduce' })`, beside RFC 0249's scheme and theme in the same capability, cookie and head script. There is no `full`: no setting in an app turns on motion the platform turned off.
- D9: `keel check` refuses an animation over 5 s with no `paused` control (E1828, WCAG 2.2.2), a transition that moves under reduced motion (E1829, 2.3.3), and a flash over 3 a second (E1830, 2.3.1, judged on what tokens say); a reduced form that moves is a token format error.
- D10: motion from code: `appearance(ctx).reduced()` is a reactive read; `frames(ctx, step)` is a frame loop that runs as a RFC 0245 `task` of the running scope, driven by `ctx.clock` under a sim ctx; host code gets `out.frame(step)`. `requestAnimationFrame` and `matchMedia` are E1601 with the sanctioned call named. A drag, a spring, canvas, video and 3D are host code. No spring helper in the kernel or the stdlib yet.
- D11: no new section at first; the motion text that took the sections past their budget is gathered into k.motion (Spec diff). `spec.map` is at 1,642 of 1,660 tokens and the `keel docs` map at 1,689 of 1,690, and every section file adds a line to the `keel docs` map whether or not the spec map lists it. The text sits in the sections with room that own each part.
- Codes E1827 to E1831. ADR-0288.

## Problem
- Tokens hold a `motion` group of named durations (`brandTokens` holds `fast: 120ms`), each a custom property `--k-motion-<name>`, each set to `0ms` inside `@media (prefers-reduced-motion: reduce)` (`packages/ui/src/css/compileStyles.ts`, `rootBlocks`). Nothing reads them. The style vocabulary (`packages/ui/src/internal/styleProps.ts`, `vocabulary.ts`) has no transition, animation, opacity or transform prop, so a hover fade, a pressed scale or a spinner needs CSS Keel refuses (E1803) or a `Host`.
- States compile to atomic classes under their selectors (`packages/ui/src/internal/states.ts`: `selected`, `checked`, `pressed`, `expanded`, `current`, `highlighted`, `hover`, `focusVisible`, `active`, `disabled`), and RFC 0249's themes re-value custom properties under a selector, with a seam left for `motion` in a theme. A transition is the missing piece that makes both animate.
- `If` and `For` remove content in one synchronous effect (`packages/runtime-dom/src/ops/cond.ts`, `internal/renderUnit.ts`: `clear()` disposes the owner, then removes the nodes; `ops/list.ts` disposes a row whose key left). Nothing runs between "the branch is false" and "the node is gone", so nothing can leave. The `dialog` `Part` closes with `el.close()` at once (`packages/ui/src/aria/Part.ts`); a std-headless toast is a `For` row.
- The router swaps views in `commit()` (`packages/router/src/internal/createRouterWith.ts`) and then moves focus and scroll (`afterNavigate.ts`). Nothing in the repo calls `document.startViewTransition`.
- Code cannot read the preference: no `matchMedia` anywhere, and `requestAnimationFrame` appears only in `Host`'s lifecycle (`packages/runtime-dom/src/ops/host.ts`). In app code it is already E1601 with no sanctioned call to name.
- `keel check` judges nothing about motion. WCAG 2.2.2 (pause, stop, hide), 2.3.1 (three flashes) and 2.3.3 (animation from interactions) have no rule, and the a11y evidence lists them as criteria no rule maps to.

## Proposal

### The tokens
An app on the brand with motion, a calm theme and page transitions. It type-checks against `defineTokens<const T extends Tokens>` once `Tokens` gains the groups of k.values:

```ts
// tokens.ts
import { defineTokens } from "@keel/ui";
import { brandTokens } from "@keel/ui/brand";

export const tokens = defineTokens({
  ...brandTokens,
  size: { ...brandTokens.size, icon: "20px", bar: "3px" },
  radius: { ...brandTokens.radius, round: "999px" },
  border: { ...brandTokens.border, spinner: "2px solid var(--k-color-text)" },
  motion: {
    ...brandTokens.motion,
    quick: "160ms",
    base: { full: "240ms", reduced: "150ms" },
    slow: "900ms",
    step: "40ms",
  },
  ease: { out: "cubic-bezier(0.2, 0, 0, 1)", in: "cubic-bezier(0.4, 0, 1, 1)", even: "linear" },
  opacity: { clear: "0", solid: "1" },
  shift: { none: "0 0", down: "0 12px", off: "-100% 0" },
  scale: { one: "1", press: "0.97" },
  rotate: { turn: "1turn" },
  keyframes: {
    fade: { from: { opacity: "clear" } },
    fadeOut: { to: { opacity: "clear" } },
    rise: { from: { opacity: "clear", shift: "down" }, reduced: "fade" },
    sink: { to: { opacity: "clear", shift: "down" }, reduced: "fadeOut" },
    spin: { to: { rotate: "turn" } },
    progress: { from: { shift: "off" }, to: { shift: "none" } },
  },
  view: {
    page: { duration: "base", ease: "out", out: "fadeOut", in: "fade" },
    share: { duration: "base", ease: "out" },
  },
  base: {
    ...brandTokens.base,
    button: {
      ...brandTokens.base.button,
      transition: { props: ["bg", "scale"], duration: "quick", ease: "out" },
      states: { ...brandTokens.base.button.states, active: { scale: "press" } },
    },
  },
  themes: {
    calm: {
      motion: { quick: "240ms", base: { full: "400ms", reduced: "150ms" } },
      shift: { down: "0 4px" },
    },
  },
});
```

A designer reads it as three things. How things move: each duration, easing and distance has a name. What a movement is: `rise` comes up 12px and fades in, and under reduced motion it is `fade`, an opacity change only. The default: every button fades its background and shrinks a little when pressed. `calm`, a `choice` theme, slows everything and moves a third as far without touching a component.

`base` reads `150ms` as `base`'s reduced value: a fade that a visitor who asked for less motion still sees, since a cut can hide that something changed. `spin` and `progress` name no reduced form, so under reduced motion they do not run.

### Transitions
A button whose background and scale transition on hover and press. With the `base.button` set above it needs no prop at all. A one-off at a use:

```tsx
// modules/cart/AddButton.tsx
import { signal } from "@keel/reactive";
import { type Infer, s } from "@keel/schema";
import { Button } from "@keel/ui";

export const Props = s.object({ id: s.string() });

export default function AddButton(props: Infer<typeof Props>) {
  const added = signal(0);
  return (
    <Button
      id={`${props.id}.add`}
      onClick={() => added.set(added.get() + 1)}
      transition={{ props: ["bg", "scale"], duration: "quick", ease: "out" }}
      states={{ hover: { bg: "accent" }, active: { scale: "press" } }}
    >
      {added.get() === 0 ? "Add to cart" : `In cart: ${added.get()}`}
    </Button>
  );
}
```

The CSS, one rule per value as every style prop has:

```css
.k-tr-1q7b{transition:background-color var(--k-motion-quick) var(--k-ease-out),scale var(--k-motion-quick) var(--k-ease-out)}
.k-hover-bg-accent:hover{background-color:var(--k-color-accent)}
.k-active-scale-press:active{scale:var(--k-scale-press)}
```

A transition runs whenever the computed value changes, whatever changed it: a state, a class bound to a signal, a breakpoint, a scheme or theme switch. Only the class's hash is the compiler's; the rule's declarations are the contract.

What may transition, and why:
- `opacity`, `shift`, `scale`, `rotate`: the compositor animates them with no layout and no paint. Allowed.
- `bg`, `fg`, `shadow`, `radius`, `border` (`border-color` only, so a width change is a cut): one element repaints per frame and nothing moves. Allowed; a hover colour change is the most common transition a site has.
- `p`, `px`, `py`, `m`, `mx`, `my`, `gap`, `w`, `h`, `fontSize`, `weight`, `font`: each frame lays out the page. Refused, as a type and as E1827 `transition on w lays out the page each frame; animate shift or scale`. A disclosure that grows in height is the case this costs (For the operator, 2).

Transform as style props: `shift="down"`, `scale="press"`, `rotate="turn"`, `opacity="clear"` compile to the individual CSS properties `translate`, `scale`, `rotate` and `opacity`, so they compose with each other and with a transition of each. They are responsive and take `states` like any style prop. `shift` is physical: x runs right in `ltr` and `rtl` pages alike.

`opacity` at rest dims text, so E1804 judges it: `fg` and `bg` blended at the element's opacity over the backdrop the chain finds. `<Text fg="text" opacity="dim">` at 0.5 over `surface` is 3.31:1 and fails; at 0.7 it is 6.29:1.

### Keyframes
`keyframes` tokens hold frames that name tokens only, so a theme that re-values `shift.down` re-values every animation that uses it, and the grammar admits no CSS string:

```css
:root{--k-keyframes-rise:k-rise;--k-keyframes-spin:k-spin}
@media (prefers-reduced-motion: reduce){:root{--k-keyframes-rise:k-fade;--k-keyframes-spin:none;--k-motion-quick:0ms;--k-motion-base:150ms}}
:root[data-k-motion="reduce"]{--k-keyframes-rise:k-fade;--k-keyframes-spin:none;--k-motion-quick:0ms;--k-motion-base:150ms}
@keyframes k-rise{from{opacity:var(--k-opacity-clear);translate:var(--k-shift-down)}}
@keyframes k-spin{to{rotate:var(--k-rotate-turn)}}
```

A reduced form holds no `shift`, `scale` or `rotate`: a `reduced` that names one is E1807 at `keyframes.<name>.reduced`. So Keel states its distance for WCAG 2.3.3 as zero: under reduced motion nothing moves.

A spinner with its pause:

```tsx
// modules/reports/Loading.tsx
import { signal } from "@keel/reactive";
import { type Infer, s } from "@keel/schema";
import { Box, Button, Text } from "@keel/ui";

export const Props = s.object({ id: s.string(), label: s.string({ min: 1 }) });

export default function Loading(props: Infer<typeof Props>) {
  const stopped = signal(false);
  return (
    <Box id={`${props.id}.loading`} direction="row" gap="2" align="center">
      <Box
        id={`${props.id}.mark`}
        w="icon"
        h="icon"
        border="spinner"
        radius="round"
        animate={{ name: "spin", duration: "slow", ease: "even", iterations: "infinite" }}
        paused={stopped}
      />
      <Text id={`${props.id}.text`} role="status">
        {props.label}
      </Text>
      <Button id={`${props.id}.pause`} look="secondary" onClick={() => stopped.set(!stopped.get())}>
        {stopped.get() ? "Play" : "Pause"}
      </Button>
    </Box>
  );
}
```

Without `paused={stopped}`, `keel check` says:

```
E1828 modules/reports/Loading.tsx:16:9 animation "spin" plays without end with no paused control
```

The status text carries the meaning; the mark is decoration that a visitor can stop and that reduced motion stills. An animation of at most 5 s needs no control: `iterations: 3` of `slow` is 2.7 s.

A flash, judged where tokens can say it: `blink` from `bg: "text"` to `bg: "surface"` at `200ms` repeating is 5 flashes a second:

```
E1830 modules/promo/Sale.tsx:12:7 animation "blink" flashes 5 times a second; at most 3
```

`direction: "alternate"` halves it to 2.5 and passes. The judge takes the element as large, since it cannot see the area WCAG's threshold counts; it cannot judge a red flash, video, a `Host`'s drawing or a class a handler toggles fast. The RFC says so and so does `keel explain E1830`.

### Enter and exit
A dialog that fades and slides in and out:

```tsx
// modules/cart/ConfirmRemove.tsx
import { signal } from "@keel/reactive";
import { type Infer, s } from "@keel/schema";
import { Box, Button, Heading, Text } from "@keel/ui";
import { Part } from "@keel/ui/aria";

export const Props = s.object({ id: s.string() });

export default function ConfirmRemove(props: Infer<typeof Props>) {
  const open = signal(false);
  return (
    <Box id={`${props.id}.item`} direction="row" gap="2">
      <Button id={`${props.id}.remove`} onClick={() => open.set(true)}>
        Remove
      </Button>
      <Part
        id={`${props.id}.confirm`}
        role="dialog"
        labelledBy={`${props.id}.confirm.title`}
        open={open}
        onDismiss={() => open.set(false)}
        enter={{ name: "rise", duration: "base", ease: "out" }}
        exit={{ name: "sink", duration: "quick", ease: "in" }}
        bg="card"
        p="4"
        direction="column"
        gap="3"
      >
        <Heading id={`${props.id}.confirm.title`} level={2}>
          Remove this item?
        </Heading>
        <Text id={`${props.id}.confirm.body`}>It leaves your cart now.</Text>
        <Button id={`${props.id}.confirm.keep`} look="secondary" onClick={() => open.set(false)}>
          Keep it
        </Button>
      </Part>
    </Box>
  );
}
```

When `open` turns false, focus returns to the Remove button in that commit (k.aria's rule, unchanged), the dialog takes `inert` and `data-k-exiting`, `sink` plays for `quick`, and `close()` runs when it ends. The page stays modal for those 160 ms, the length the visitor waits; under reduced motion `sink` is `fadeOut` at `0ms`, so it closes in the commit.

A list whose items enter staggered (K5's live board, a search's results):

```tsx
// modules/board/Cards.tsx
import { For } from "@keel/runtime-dom";
import { type Infer, s } from "@keel/schema";
import { Box, Text } from "@keel/ui";
import { Card } from "./Card.schema.ts";

export const Props = s.object({ id: s.string(), cards: s.array(Card) });

export default function Cards(props: Infer<typeof Props>) {
  return (
    <Box id={`${props.id}.cards`} as="ul" direction="column" gap="2">
      <For each={props.cards} key="id">
        {(card) => (
          <Box
            id={`${props.id}.card.${card.id}`}
            as="li"
            enter={{ name: "rise", duration: "base", ease: "out", stagger: "step" }}
            exit={{ name: "fadeOut", duration: "quick", ease: "in" }}
          >
            <Text id={`${props.id}.card.${card.id}.title`}>{card.title}</Text>
          </Box>
        )}
      </For>
    </Box>
  );
}
```

Six cards a commit inserts start 0, 40, 80, 120, 160 and 200 ms apart; past the twelfth they start together, so a long list does not keep a visitor waiting. Cards present at the first render, and in server HTML, do not enter.

How exit fits the kernel:
- **Scopes.** The content's scope is disposed when the op removes it, exactly as without `exit`: effects stop, its tasks abort, a `Host` disposes, a computed read after it is E1205 as before. The exiting element is DOM only, holding its last values. Nothing in the reactive graph waits for an animation.
- **Focus and the a11y tree.** `inert` takes it out of both at once; focus inside it moves as on removal (k.head's rules after a navigation, the dialog's `returnFocus`). A screen reader user hears the new state when a sighted user starts seeing it.
- **Ids.** The runtime strips `id` and `data-k` from the exiting subtree, so the content that replaces it (an `If` toggled back) is the only element with its ids, and `find` cannot reach it.
- **Server.** `enter` and `exit` write classes only; their rules need `data-k-entering` or `data-k-exiting`, which only the client sets. Server HTML and resume play nothing, so content painted at load never jumps.
- **A navigation.** The old page goes at once (or into a page transition's snapshot); an `exit` in it does not play.
- **Tests.** Below.

Reordering (FLIP) is out. Measuring every moving row before and after each commit is a forced layout per commit that the runtime does nowhere today. A reorder that comes from a navigation (std-tables sorts by navigating) gets it from the platform: rows with `share` values in a navigation with `transition: true` move in the page transition. A reorder from a signal write is a cut (For the operator, 4).

### Page transitions and a shared image
With `view` in the tokens above, the router runs each navigation to another route inside `document.startViewTransition`: the old page fades out, the new fades in, both for `base`. A recipe list and its page, with the image flying between them:

```tsx
// modules/recipes/RecipeRow.tsx
import { type Infer, s } from "@keel/schema";
import { Image, Link, Text } from "@keel/ui";
import { recipes } from "./recipes.contract.ts";

export const Props = s.object({ id: s.string(), recipeId: s.int({ min: 1 }), title: s.string(), photo: s.string() });

export default function RecipeRow(props: Infer<typeof Props>) {
  return (
    <Link id={`${props.id}.link`} to={recipes.href("recipes.show", { recipeId: props.recipeId })}>
      <Image id={`${props.id}.photo`} src={props.photo} alt="" share={`recipe.${props.recipeId}`} w="thumb" />
      <Text id={`${props.id}.title`}>{props.title}</Text>
    </Link>
  );
}
```

The recipe page writes `<Image ... share={`recipe.${props.params.recipeId}`} w="full" />`. At the transition the runtime names the list's image for `recipe.7` (it is in the viewport) and, after the commit, the page's, through a constructed stylesheet that lives as long as the transition, so no element gets a `style` attribute and the CSP holds. The platform morphs one into the other for `view.share`'s duration.

- **Focus, scroll, announcements.** The update the API runs is the router's commit with its scroll and focus moves. The new state is captured at the top of the page (or the restored position on back), focus is on the new `h1`, and the title changes, all as without a transition. A screen reader hears what it hears today; the transition is pixels only.
- **Pointer input.** For the transition's length the platform sends no pointer event to the page. `base` is 240 ms; a designer who makes it long makes the site slow to click.
- **Back.** `view.page.back` holds the keyframes for a move to an earlier entry (a slide the other way); the router types that transition `back`.
- **Missing API, reduced motion, the harness.** A cut: the router commits as it does now.
- **A static site (A1, K1).** The CSS holds `@media (prefers-reduced-motion: no-preference){@view-transition{navigation:auto}}`, so a link between two pages of a site with no script crossfades with the same values. Shared elements need the runtime, so a page with no islands has the page transition and no shared elements.
- **Opting out.** `navigate(href, { transition: false })` cuts; a navigation that keeps the page (a search change) runs one only with `transition: true`.

### Scroll-driven and in-view
A reading-progress bar:

```tsx
<Box
  id="doc.progress"
  w="full"
  h="bar"
  bg="accent"
  shift="off"
  animate={{ name: "progress", ease: "even", timeline: "scroll" }}
/>
```

`timeline: 'scroll'` is the page's scroll progress; `timeline: 'view'` with `range: 'enter' | 'exit' | 'cover' | 'contain'` is the element's passage through the viewport, for a section that fades in as it arrives. Neither takes a duration, delay or iterations, and neither needs a pause (the visitor drives it). The rules sit in `@supports (animation-timeline: scroll())`, so where the browser lacks it the element shows its own props: here `shift="off"`, a bar out of sight. `progress` has no reduced form, so under reduced motion the bar is out of sight too: it is decoration.

Refused: a timeline on another scroller, a named timeline shared between elements, `scroll-behavior`, scroll snapping and anything that moves the page itself. Each is a place where the page stops doing what the visitor's scroll asks.

### Reduced motion, per feature

| feature | under reduced motion |
| --- | --- |
| a transition | runs at its duration's `reduced`, `0ms` unless given; E1829 refuses a moving prop with a `reduced` above `0ms` |
| a keyframes animation | runs its `reduced` form (opacity, colour, shadow only) or does not run; its element shows its own props |
| enter and exit | the same; an exit with nothing to play removes in the commit |
| a page transition | a cut: no `startViewTransition`; a document load's pseudo-elements take `animation:none` |
| a shared element | none (it is part of the page transition) |
| scroll-driven | its reduced form or nothing |
| `frames(ctx, step)` | runs; code reads `reduced()` and shows the end state |
| a `Host` | reads `still` (or what the app passes) in its `value` |

Reduced motion is the platform's preference or the visitor's own choice, one mechanism with RFC 0249's appearance:

```tsx
// modules/settings/MotionSetting.tsx
import type { Ctx } from "@keel/ctx";
import { type Infer, s } from "@keel/schema";
import { appearance, Checkbox } from "@keel/ui";

export const Props = s.object({ id: s.string() });

export default function MotionSetting(props: Infer<typeof Props>, ctx: Ctx) {
  const a = appearance(ctx);
  return (
    <Checkbox
      id={`${props.id}.motion`}
      label="Reduce motion"
      checked={a.motion() === "reduce"}
      onChange={(on) => a.set({ motion: on ? "reduce" : "system" })}
    />
  );
}
```

`data-k-motion="reduce"` and the `keel-motion` cookie join `data-k-scheme` and `data-k-theme`; a `node` document writes the attribute, and the head script sets it in a `static` or `client` build whose code calls `set` with `motion`, so the first paint is already still. The `calm` theme sits beside it in `ThemeSelect`: a visitor who wants slower motion picks `calm`, one who wants none ticks the box.

What `keel check` judges, and the evidence: E1828 (2.2.2), E1829 (2.3.3) and E1830 (2.3.1) at each use and in the render check, so each maps to its criterion in k.a11y Claims and `keel ledger` gives `a11y:<project>:<route>#2.3.1` and the others a rung as it does 1.4.3. A6 reads in `keel evidence` that a route has no unpaused endless animation, no moving transition under reduced motion and no token flash, and, in the explain text, what that judgement cannot see.

### Motion from code
A canvas chart that honours reduced motion (L2, K6). The app passes the preference in `value`, so a change is an `update`:

```tsx
// modules/sales/SalesChart.tsx
import type { Ctx } from "@keel/ctx";
import { type Infer, s } from "@keel/schema";
import { appearance, Host } from "@keel/ui";
import { ChartInput } from "./ChartInput.schema.ts";

export const Props = s.object({ id: s.string(), summary: s.string({ min: 1 }), points: s.array(s.number()) });

export default function SalesChart(props: Infer<typeof Props>, ctx: Ctx) {
  return (
    <Host
      id={`${props.id}.chart`}
      role="img"
      label={props.summary}
      input={ChartInput}
      value={{ points: props.points, still: appearance(ctx).reduced() }}
      code={() => import("./salesChart.ts").then((m) => m.salesChart)}
      h="chart"
    />
  );
}
```

```ts
// modules/sales/ChartInput.schema.ts
import { s } from "@keel/schema";

export const ChartInput = s.object({ points: s.array(s.number()), still: s.boolean() });
```

```ts
// modules/sales/salesChart.ts
import type { Infer } from "@keel/schema";
import { hostCode } from "@keel/ui";
import type { ChartInput } from "./ChartInput.schema.ts";

type Value = Infer<typeof ChartInput>;
interface State {
  readonly canvas: HTMLCanvasElement;
  readonly frame: (step: (dt: number) => boolean | void) => void;
}

function draw(canvas: HTMLCanvasElement, points: readonly number[], shown: number): void {
  const g = canvas.getContext("2d");
  if (g === null) return;
  const top = Math.max(1, ...points);
  const w = canvas.width / Math.max(1, points.length);
  g.clearRect(0, 0, canvas.width, canvas.height);
  g.fillStyle = canvas.ownerDocument.defaultView?.getComputedStyle(canvas).color ?? "#1a191e";
  points.forEach((p, i) => {
    const h = (p / top) * canvas.height * shown;
    g.fillRect(i * w, canvas.height - h, w - 2, h);
  });
}

function grow(s: State, v: Value): void {
  if (v.still) return draw(s.canvas, v.points, 1);
  let shown = 0;
  s.frame((dt) => {
    shown = Math.min(1, shown + dt / 600);
    draw(s.canvas, v.points, shown);
    return shown < 1;
  });
}

export const salesChart = hostCode<Value, never, State>({
  mount(node, value, out) {
    const canvas = node.ownerDocument.createElement("canvas");
    node.append(canvas);
    const s: State = { canvas, frame: out.frame };
    grow(s, value);
    return s;
  },
  update(s, value) {
    grow(s, value);
  },
});
```

The bars grow for 600 ms, or appear at once for a visitor who asked for less. `out.frame` stops at dispose. A raw `requestAnimationFrame` here is E1601 naming `out.frame(step)`; in a component it names `frames(ctx, step)`; `matchMedia` names `appearance(ctx).reduced()`.

`frames(ctx, step)` is for component code that animates a value, a count-up for example. It is built on RFC 0245's `task` (beside it would be a second owner of browser work with a lifetime): the running scope owns it, disposing the scope aborts it, `step` returning `false` ends it, a throw goes where the scope's errors go, and on a server it is E1209. Under a sim ctx it steps on `ctx.clock`, 16 ms a frame, so `ctx.clock.advance(160)` is ten frames: a test drives it as it drives a timer.

App code holds no element (E1252), so `element.animate` is reachable only in host code, where it is allowed on the code's own nodes: they and their animations end at dispose. A drag that follows a pointer, a physics spring, video, an animated vector asset (Lottie, through `customElement` or a canvas) and 3D are host code too. `document.startViewTransition` stays E1252: a page transition is a `view` token.

A spring or physics helper belongs nowhere yet. A spring as an easing is a `linear()` token, which a design tool can export sampled. A spring that carries a drag's velocity is math over `out.frame` or `frames`, needing no kernel seam; it becomes `@keel/std-motion` when an app needs one.

### A test of the dialog that never sleeps (A7)

```ts
// modules/cart/ConfirmRemove.test.ts
import { render } from "@keel/testing";
import { appearance } from "@keel/ui";
import { expect, test } from "vitest";
import ConfirmRemove from "./ConfirmRemove.tsx";

test("the confirm dialog opens and closes with no wait for its motion", async () => {
  const h = render(ConfirmRemove, { props: { id: "cart" } });
  await h.fire("cart.remove", "click");
  expect(h.focusOrder()).toContain("cart.confirm.keep");
  await h.fire("cart.confirm.keep", "click");
  expect(h.focusOrder()).not.toContain("cart.confirm.keep");
  expect(h.focusOrder()).toContain("cart.remove");
  h.dispose();
});

test("with reduced motion the dialog behaves the same", async () => {
  const h = render(ConfirmRemove, { props: { id: "cart" } });
  expect(appearance(h.ctx).set({ motion: "reduce" })).toBe(true);
  await h.fire("cart.remove", "click");
  await h.fire("cart.confirm.keep", "click");
  expect(h.focusOrder()).not.toContain("cart.confirm.keep");
  h.dispose();
});
```

No animation runs in the harness or under `simulate`: an enter sets no attribute and an exit removes, or closes, in the commit. `fire` resolves on the final DOM; nothing sleeps and no clock moves for motion. `frames` is the one motion that runs under a sim ctx, on `ctx.clock`. The browser end of the same feature, that the exiting element really stays 160 ms, is an end-to-end case in Chromium for RFC 0244's runner, which a person can watch with the platform's animations running.

### Libraries (L1, L2)
A toast library ships its motion with its own names, which the app re-values as RFC 0243 has it re-value any library token:

```ts
// node_modules/@acme/ui/src/acmeTokens.ts (module id `acme`)
import { defineTokens } from "@keel/ui";

export const acmeTokens = defineTokens({
  motion: { "acme.toast": "200ms" },
  ease: { "acme.out": "cubic-bezier(0.2, 0, 0, 1)" },
  opacity: { "acme.clear": "0" },
  shift: { "acme.in": "0 16px" },
  keyframes: {
    "acme.fade": { from: { opacity: "acme.clear" } },
    "acme.toastIn": { from: { opacity: "acme.clear", shift: "acme.in" }, reduced: "acme.fade" },
  },
  look: {
    "acme.toast": {
      enter: { name: "acme.toastIn", duration: "acme.toast", ease: "acme.out" },
      exit: { name: "acme.fade", duration: "acme.toast", ease: "acme.out", delay: "acme.toast" },
    },
  },
});
```

The app spreads `acmeTokens` (E1810 asks it to), writes `"acme.toast": "160ms"` to match its own `quick`, and its `calm` theme re-values `acme.toast` too. E1828 to E1830 judge the library's looks in the library's own folder before it ships, and at each use in the app.

### Design mode (RFC 0253): what it needs, and where it is
- Every motion value is one custom property (a duration, an easing, a distance, a keyframes name), so a live edit is one declaration, as for colours. A keyframes token's frames name tokens, so editing `shift.down` reshapes `rise` live; adding a frame rebuilds the stylesheet, which `keel dev` serves anyway.
- A preview needs to replay an element's `enter`, `exit` or `animate` on demand and to slow every animation down. Both are dev-only runtime calls on the platform's `getAnimations()` (restart, `playbackRate`), with no change to the model. Reduced motion is previewed with `appearance(ctx).set({ motion: 'reduce' })`.
- The checks are token-and-props judgements with no build, so E1828 to E1830 rerun on an edited token set as E1804 does.

### What stays out
- An arbitrary CSS string, a `style` prop or a raw `@keyframes`: the positive grammar is what keeps tokens from reaching outside the stylesheet (k.values).
- A required animation library. Nothing here needs one, and one in a `Host` is the app's choice.
- Video, Lottie-style assets and 3D: a `Host`. A `Video` base element is a separate RFC when an app needs it.
- A list reorder from a signal write (FLIP), motion along a path, a stagger beyond 12 rows, the `::backdrop` of a dialog (no style prop reaches it), a `full` motion setting.

### Cost
- **An app that uses none of it.** `@keel/ui` and `@keel/ui/aria` gain types and vocabulary rows only, under 100 bytes gzip. `@keel/runtime-dom/ops` gains one hook in the unit's `clear()`, under 40 bytes gzip; the enter, exit, stagger and shared-element code is `@keel/runtime-dom/motion`, which compiled output imports only where an element writes `enter`, `exit` or `share`. The router's transition code is a dynamic import taken only with a `view` group. The head script grows by the `keel-motion` read (inside its 300 bytes) and ships for motion only in an app that sets it. `frames` is its own entry. `budgets.mjs` measures each.
- **CSS.** Each motion token about 30 bytes, twice more for its reduced blocks; a keyframes token about 40 bytes plus 30 a declaration, its name property 60 more; a transition, an animation, an enter or an exit about 90 bytes per distinct value; stagger 12 rules, about 600 bytes, once an element writes it; the page transition about 400 bytes. The tokens above with every example on this page: about 3.2 kB before gzip.
- **Check time.** Each motion prop is a literal read and a few token lookups; the flash judge runs once per keyframes, duration and iteration count, cached. `check.injected10` and the golden apps, which write none, do not move.

## Alternatives
- **CSS strings for transitions and keyframes.** Every value a designer types would be outside the grammar that keeps tokens safe, and nothing could judge a flash or a reduced form.
- **Motion tokens off entirely under reduced motion, with no `reduced` value.** A fade that tells a visitor something changed would vanish with the slide. WCAG 2.3.3 asks to remove motion, not every change.
- **Reduced form as a class swap per element.** Each animation class would need a reduced twin and a selector per condition. One custom property per keyframes keeps it a value, as a scheme is.
- **`@starting-style` and `transition-behavior: allow-discrete` for enter and exit, no runtime.** It cannot keep a `For` row or an `If` branch the reactive graph removed, it plays at load, and Safari and Firefox lag on discrete transitions. Keel would still need the runtime for rows.
- **Keeping the exiting content's scope alive until the exit ends.** Its effects would run on a branch the app considers gone, reading state it no longer guarantees (E1205), and a test would have to wait for it.
- **Animations driven by the sim clock in the harness.** happy-dom runs no CSS animation, so the harness would be simulating a browser it cannot check. The final DOM is what a test asserts; the browser end is an end-to-end case.
- **Page transitions as an `enter` and `exit` on each page's root.** Both pages would be in the document at once, with two `main`s and two `h1`s; the View Transitions API keeps one DOM and animates pixels.
- **`share` as a literal class compiled ahead.** A list's images need one name per row; the runtime naming the pair at the transition keeps names dynamic and the page free of `style` attributes.
- **A `full` motion setting.** A site cannot know whether the platform setting is a medical need; a mis-tick in an app would undo it.
- **Layout transitions warned, not refused.** A warning with no way to answer it stays in every run; the type refusal is one way and names the alternative.
- **A spring in the kernel.** No case needs one that `linear()` or a frame loop does not cover; it can be a std package without a kernel change.

## Spec diff
Applied in commit 1 (`rfc:0252 spec text`), status `proposed` text inside the sections that own each part; no section's status changes.
- k.values: table rows `motion` (pairs), `ease`, `opacity`, `shift`, `scale`, `rotate`, `keyframes`, `view`; the refusal path names `full`, `reduced` and a frame; Contrast gains opacity at rest; Themes admits `motion`, `ease`, `opacity`, `shift`, `scale`, `rotate` and keeps `keyframes` and `view` out. Conformance #1 to #10 unchanged; #11 to #14 new.
- k.compiler: Motion CSS (custom properties, `@keyframes k-<name>`, `--k-keyframes-<name>`, the two reduced blocks, a theme's reduced values, library names). Conformance #23 new.
- k.aria: Motion (the transform props, `transition`, `animate` with timelines, `paused`, pointers to `enter`, `exit`, `share`); Rules gain E1827 and E1831. Conformance #16 to #18 new.
- k.runtime: Motion (enter, stagger, exit with scopes, inert, ids, the dialog, the harness) and Motion checks (E1828, E1829, E1830 and their k.a11y Claims criteria); Rules name them. Conformance #14 to #19 new.
- k.head: Page transitions (the router's `startViewTransition`, the CSS, `@view-transition`, cuts, `share` and its naming). Conformance #12 to #15 new.
- k.router: `navigate`'s `transition` option, pointing to k.head. No clause changes.
- k.ctx: Motion (`appearance(ctx)`'s `motion()`, `reduced()` and `set({ motion })`, `data-k-motion`, `keel-motion`, the head script; `frames(ctx, step)`); E1601 adds `matchMedia` and names the motion replacements. Conformance #25 to #28 new.
- k.host-code: `out.frame`; Motion (host code animates its own nodes; what is host code). Conformance #7 new.
- k.ui: the groups list, the style props sentence and the motion token sentence; conformance #3 re-worded (the behaviour changed: a `{ full, reduced }` value resolves to its `reduced`). `packages/ui/conformance/` re-quotes it.
- k.motion, gathered from the sections above when they passed the section budget, each clause whole: k.values' motion group rows and conformance #13 to #15, k.ui conformance #3, k.compiler Motion CSS and its clause, k.aria's `animate` and its timeline clause, k.runtime Motion checks and their three clauses, k.ctx Motion, `frames`, E1601's motion messages and their four clauses. Each old section keeps a one-line pointer; k.motion sits in the ui area.
- From the persona design review: a dialog's exit plays on the closed dialog (`close()` in the commit, focus moved, a `dialog[data-k-exiting]` rule keeping it shown outside the top layer); an exit is bounded by delay plus duration plus one frame; a delay plus duration of 0 ms runs no animation; an element removed while entering loses `data-k-entering`; an exiting `For` row stays where it was through a reorder; E1828 and E1829 judge each theme; E1830 judges the reduced form at reduced values and names the duration that passes; `frames` calls `step(dt, reduced)`; the head script ships where a `set` argument may hold `motion` or the tokens hold `keyframes`, `view` or a motion pair; `view.page.duration` is at most 1000 ms; `range: 'entry'`; E1831's message says what to write, `keel check` refuses two literal values in one file, a production duplicate is a cut, and the first 32 values are named; `back` falls back to `page`'s keyframes where transition types are missing; E1601 names `appearance(ctx).reduced()` only for a reduced-motion query.
- Glossary: **reduced motion**, **exiting element**, **page transition**, **shared element**.
- Map: unchanged. Not applied, for the builder: k.a11y Claims' map of codes to criteria gains `E1828 2.2.2 · E1829 2.3.3 · E1830 2.3.1` in code; k.a11y is at 3,095 of 3,100 tokens, so its text says it in k.runtime Motion checks.

## Conformance diff
By the `conformance-writer`, from the spec text.
- `packages/ui/conformance/motion-values.test.ts`: k.values #11 to #13. `packages/check/conformance/opacity-contrast.test.ts`: k.values #14.
- `packages/ui/conformance/motion-css.test.ts`: k.compiler #23, k.aria #16's CSS half, #17 and #18, k.head #13.
- `packages/check/conformance/motion-checks.test.ts`: k.aria #16's E1827 half, k.runtime #17 to #19 (E1828, E1829, E1830).
- `packages/runtime-dom/conformance/enter-exit.test.ts`: k.runtime #14 with `@keel/testing` in `packages/testing/conformance/` if the deps order needs it; #15 and #16 are Chromium.
- `packages/router/conformance/page-transitions.test.ts`: k.head #12; #14 is Chromium. `packages/testing/conformance/share-e1831.test.ts`: k.head #15.
- `packages/check/conformance/e1601-motion.test.ts`: k.ctx #25. `packages/ui/conformance/frames.test.ts`: #26. `packages/ui/conformance/appearance-motion.test.ts`: #27. `packages/server/conformance/motion-cookie.test.ts`: #28.
- `packages/ui/conformance/host-frame.test.ts`: k.host-code #7.
- `fixtures-by-code.ts`: E1827 to E1831; E1601's two new messages.
- Owed as end-to-end cases for RFC 0244's runner (Chromium): k.runtime #15 and #16, k.head #14; the compiled CSS of the `tokens.ts` above parses with `cssRules.length` equal to the rules emitted (k.values Stylesheet with every new form); the button's `scale` is `0.97` 80 ms into a press at `quick`; a cross-document link between two static pages runs a view transition and none under emulated reduced motion.

## Migration
None. No in-tree app writes a motion prop, and `brandTokens`' `motion: { fast: "120ms" }` keeps its meaning. k.ui's conformance #3 is re-quoted.

## Token impact
- Spec: k.values 2,290 to 3,095; k.aria 2,297 to 3,093; k.runtime 1,510 to 3,020; k.head 1,456 to 2,140; k.compiler 1,727 to 2,159; k.ctx 2,113 to 2,715; k.host-code 1,003 to 1,191; k.ui 3,002 to 3,057; k.router 2,526 to 2,537. No limit moves. `spec.map` stays 1,642 of 1,660 and the `keel docs` map 1,689 of 1,690.
- `keel explain`: five entries (E1827 to E1831), each under 300 tokens; E1830's states what the flash judge cannot see.

## Build plan
1. This lane: the spec text, then this RFC and ADR. 2. `conformance-writer`, after RFC 0249's and RFC 0245's merges (`frames` stands on `task`). 3. Build, by package:
- `@keel/ui`: `TokenSchema`'s new groups and `motion` pairs (`internal/valueForms.ts`), themes' groups; `compileStyles`: the custom properties, `@keyframes`, `--k-keyframes-<name>`, both reduced blocks, the theme layer's reduced values, the view-transition rules; `styleProps` and `vocabulary`: `opacity`, `shift`, `scale`, `rotate`; the object props `transition`, `animate`, `enter`, `exit` and their one-class-per-value naming; `paused` and `share` on base elements and `Part`; `appearance`'s `motion()`, `reduced()` and `set({ motion })`; `frames` on `task`; `hostCode`'s `out.frame`.
- `@keel/runtime-dom`: the `clear()` hook, `@keel/runtime-dom/motion` (enter, stagger, exit, inert, ids, `getAnimations()` ends), the dialog's exit; `host.ts`'s `out.frame`; harness and `simulate` mode with motion off.
- `@keel/router`: `startViewTransition` around `commit`, `back` typing, `transition` on `navigate`, the shared-element naming through a constructed stylesheet, the cuts.
- `@keel/check`: E1827 to E1831, E1804's opacity blend, E1601's `matchMedia` and messages, library looks judged in the library's folder; the a11y map's three criteria.
- `@keel/testing`: the render check's E1828 to E1830; E1831 at render.
- `@keel/server` and `@keel/cli`: `keel-motion`, `data-k-motion`, the head script's third attribute and its "an app sets motion" flag from `@keel/compiler`'s `projectTokens`.
- Docs: the keel-client skill (motion props in five lines), keel-library (shipped keyframes, re-valued durations), keel-testing (no sleep, `frames` on the clock), READMEs, a changeset.
- A proof: the walkthrough app gains the cart button, the dialog, the staggered board and the recipe transition (K2, K5), each with its test; a minimal example for the scroll bar and the spinner.

## For the operator
1. **No `full` motion setting** (D8). Recommended: keep. An app can make motion calmer (a theme) or remove it (the setting), never override the platform.
2. **Layout transitions refused, height included** (D3). A disclosure that grows smoothly is the one common case this costs; it opens with a cut and its content can `enter`. Recommended: keep until `interpolate-size` is in every browser Keel supports, then admit `h` alone by RFC.
3. **A reduced form never moves** (D9): Keel's stated distance for 2.3.3 is zero, not a few pixels. Recommended: keep; it is simple to say, to check and to explain.
4. **FLIP for a signal-driven reorder is out.** Recommended: keep out; sorting by navigation gets it from the platform today, and a std-tables drag reorder is the case to watch.
5. **`brandTokens` gains no motion here.** The brand is "Monastic Utilitarianism": a brand task should decide its few values (an `ease`, a `base` duration with a reduced fade, `press`), with the brand guide's sign-off, so the scaffold starts with a button that responds.
6. **No new section** (D11). Motion text sits in eight sections. Recommended: at the next map trim, gather it into one `k.motion` with RFC 0249's themes text.
7. **`@keel/std-motion` (a spring and drag helper)** goes to `tasks/FUTURE.md`, built when an app needs it.
