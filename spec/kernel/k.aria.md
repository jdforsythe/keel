# k.aria: Widget parts
status: implemented

**Part.** `@keel/ui/aria` exports `Part`, the element stdlib widgets build on. A base element in every k.ui sense (it resumes in place); takes `id` (required), `role`, `lang`, `hidden`, the style props and a `children` thunk; it is bound (`data-k`) when it has an event prop, a `focus` or `open`, or a signal or computed. App code imports it as the stdlib does; the roles for app widgets (`grid`, `tree`, `slider`, `radiogroup`): k.roles.

**Roles.** `role` fixes the tag and the ARIA props `Part` accepts (its props type is a union discriminated by `role`; a prop another role takes is a type error). The `role` attribute is written only where it differs from the tag's implicit role.

| role | tag | props (required first) |
| --- | --- | --- |
| `listbox`, `menu` | `ul` | `label`; `activeDescendant`, `orientation`, `multiselectable` (listbox) |
| `option` | `li` | `selected`; `disabled` |
| `menuitem`, `menuitemcheckbox` | `li` | `checked` (menuitemcheckbox); `disabled` |
| `combobox` | `input type=text` | `label`, `expanded`, `controls`; `activeDescendant`, `value`; writes `aria-autocomplete="list"` |
| `button` | `button type=button` | none; `controls`, `hasPopup` (`menu`, `listbox`, `dialog`), `expanded`, `disabled` |
| `checkbox` | `input type=checkbox` | `label`, `checked` (`true`, `false`, `'mixed'`) |
| `tablist` | `div` | `label`; `orientation` |
| `tab` | `button type=button` | `selected`, `controls` |
| `tabpanel` | `div` | `labelledBy` |
| `dialog`, `alertdialog` | `dialog` | `labelledBy`, `open`; `describedBy` (required for alertdialog), `onDismiss`, `returnFocus` |
| `status`, `alert`, `generic` | `div` | none |
| `navigation`, `group` | `nav`, `div` | `label` |
| `table` | `table` | `label`; `rowCount` |
| `rowgroup` | `tbody`, `thead` with `head` | none |
| `row` | `tr` | none; `rowIndex` |
| `columnheader`, `rowheader`, `cell` | `th scope=col`, `th scope=row`, `td` | none; `sort` (`ascending`, `descending`; columnheader), `colSpan` (cell) |

`label` writes `aria-label`; wherever a role takes `label` it takes `labelledBy` instead, exactly one. `labelledBy`, `describedBy`, `controls` and `activeDescendant` are element ids (`aria-labelledby`, ...). A boolean writes `"true"` or `"false"`; `disabled` writes the attribute on `button` and `input` and `aria-disabled` elsewhere. ARIA props and `tabIndex` take a value, a signal or a computed (bound as k.ui's `value`); numbers and `sort` may be undefined.

**Behavior.**
- `focus: boolean`, reactive: when it turns from false to true it is focused after the commit. Never at first render or resume.
- `onKey(key: KeyInput) => boolean | Promise<void>` runs on a delegated `keydown` (k.runtime). `KeyInput` is `{ key, shift, alt, mod }`: `key` the DOM `key`, `mod` Ctrl or Meta. True or a promise prevents the default and stops propagation, decided as the event dispatches; the part's Boundary takes the promise's rejection, as a handler's (k.fallbacks). A key that starts async work, an activation calling an app's `Handler`, returns that call's promise, else `true`.
- `onClick`, `onFocus`, `onBlur` (bound directly, k.runtime); `onInput(value: string)` on `combobox`; each a `Handler` (k.fallbacks).
- On `option`, `menuitem` and `menuitemcheckbox`, `mousedown` is prevented, so a click leaves focus where it was.
- When `activeDescendant` changes, the element it names gets `data-k-highlighted` (the previous one loses it) and is scrolled into view (`block: 'nearest'`).
- `dialog`, `alertdialog`: `open` true calls `showModal()` after the commit and focuses the first descendant that is a `button`, `input`, `select`, `textarea`, `a[href]` or `tabindex="0"`, else the dialog (`tabindex="-1"`). `open` false, or removal while open, closes it and focuses the element `returnFocus` names, else the one focused at open, else `main`. A close request (`cancel`) is prevented and calls `onDismiss`; a platform `close` while `open` is true calls it too.

**Part styles.** `styles` on any component is `{ <part>: { <style props> } }`: the compiler collects each part's style props from that literal as a base element's (k.ui), and the component passes them to the part's `Part` or base element. Any other value, part or spread is E1823, except `props.styles` or its members, collected where written. There, on `Part` and in a `look` or `base` set, `states` takes every state below; on a base element, the first four. Each state's rule matches any of its selectors:

| state | selectors |
| --- | --- |
| `hover`, `focusVisible`, `active` | `:hover`; `:focus-visible`; `:active` |
| `disabled` | `:disabled`, `[aria-disabled="true"]` |
| `selected` | `[aria-selected="true"]` |
| `checked` | `[aria-checked="true"]`, `:checked` (a `checkbox`, `radio`, `switch`, `menuitemcheckbox`, `menuitemradio`) |
| `pressed` | `[aria-pressed="true"]` (a `button` with `pressed`) |
| `expanded` | `[aria-expanded="true"]` |
| `current` | `[aria-current]:not([aria-current="false"])` |
| `highlighted` | `[data-k-highlighted]` |

**Scheme.** `Box scheme="light"` or `scheme="dark"`, a literal read at build, writes `data-k-scheme`: on screen the element and what it holds take that scheme under the page's theme (k.schemes CSS); in an app with one scheme it is E1814. `compileStyles` (`@keel/ui/css`) takes each such element as a usage `{ props: { scheme: '<value>' } }`, whose `classes` entry is `[]`; any one turns on k.schemes CSS's subtree blocks, per scheme and in every layer but `print`: `:root [data-k-scheme="dark"]` at the top level and under `contrast`, `:root[data-k-theme="slate"] [data-k-scheme="dark"]` in a `choice` theme `slate`.

**Print.** On a base element or `Part` (k.ui), a responsive style prop takes the key `print` beside its breakpoints, in looks and `base` sets too (`p={{ base: '3', print: '0' }}`); its rule sits in `@media print` after its section's breakpoint blocks, and a `breakpoint` token named `print` is E1807. `media="screen"` hides the element in print and `media="print"` shows it in print only (class `k-media-<value>`; once an element writes it, `keel.base` holds `@media print{.k-media-screen{display:none!important}}` and `@media screen{.k-media-print{display:none!important}}`). The keyword style props `breakBefore` and `breakAfter` take `page` or `avoid`, `breakInside` takes `avoid`. A `print` theme's values apply when printing (k.schemes CSS).

**Motion.** On a base element or `Part`, in looks, `base` sets and part styles (token groups: k.values):
- `opacity`, `shift`, `scale` and `rotate` are style props, responsive and under `states`, declaring `opacity`, `translate`, `scale` and `rotate`.
- `transition={{ props, duration, ease, delay? }}`: `props` lists 1 to 9 of `opacity`, `shift`, `scale`, `rotate`, `bg`, `fg`, `shadow`, `radius` and `border` (its color only); `duration` and `delay` name `motion` tokens, `ease` an `ease` token. One class declares `transition` for each listed prop, so it runs whenever the value changes: a state, a bound prop, a breakpoint, a scheme or theme.
- `animate={{ name, duration, ease, delay?, iterations?, direction?, fill? }}`: `iterations` an integer from 1 to 100 (default 1) or `'infinite'`, `direction` `normal`, `reverse` or `alternate`, `fill` `none`, `forwards`, `backwards` or `both` (default). One class declares `animation` with `animation-name:var(--k-keyframes-<name>)`, so it plays when the class arrives (at load too); a bound value plays each new value. With `timeline: 'scroll'` (the page's scroll progress) or `timeline: 'view'` and `range` `enter`, `exit`, `cover` (default) or `contain` (the element's passage through the viewport) it takes no `duration`, `delay` or `iterations`, declares `animation-timeline` `scroll(root block)` or `view()` with `animation-range`, and sits in `@supports (animation-timeline: scroll())`: elsewhere the element shows its own props.
- `paused`, a signal or computed: true adds `k-paused` (`animation-play-state:paused`).
- `enter`, `exit` and `stagger`: k.runtime Motion. `share`: k.head Page transitions; a value on two elements of one render is E1831 in dev and in the harness.

**Rules.** E1823 unreadable `styles` (no fix) · E1827 a `transition` `props` entry outside the list, a type error too: `transition on <prop> lays out the page each frame; animate shift or scale` · E1831 `share "<value>" on two elements: <id>, <id>`.

**Conformance.**
- `option` renders `<li role="option" aria-selected="false">`; `tab` a `<button type="button" role="tab">`; `columnheader` a `<th scope="col">` and `dialog` a `<dialog>`, neither with a `role` attribute.
- `label` writes `aria-label` and `labelledBy` `aria-labelledby`; a signal bound to `expanded` changes only that attribute.
- `focus` turning true focuses the element; `focus` true at the first render, and at resume, leaves focus where it was.
- `fire(id, { type: 'keydown', key: 'ArrowDown' })` calls `onKey` with `{ key: 'ArrowDown', shift: false, alt: false, mod: false }`; a true return cancels the event, a false one does not.
- An `onKey` returning a promise that rejects with `Error('x')` cancels the event and renders the nearest Boundary's fallback with `keel.unexpected`; one returning a promise that resolves cancels the event and renders no fallback.
- A `mousedown` on an `option` is default-prevented.
- Setting `activeDescendant` to an option's id gives that option `data-k-highlighted` and removes it from the one before.
- A `dialog` given `open` true has the `open` attribute and focus on its first `button`; a `cancel` event calls `onDismiss` and leaves it open; `open` false closes it and focuses the element focused before.
- `styles={{ option: { p: '2', states: { highlighted: { bg: 'accent' } } } }}` on a stdlib component puts the `2` rule and an `accent` rule under `[data-k-highlighted]` into the CSS file, once each.
- Each role with its required props, parent and children (a `listbox` with one `option`, a `table` with one `row` of one `cell`) has no axe violations.
- An app file importing `Part` from `@keel/ui/aria` reports no diagnostic, and its `styles` are collected as a stdlib component's.
- With `brandTokens`, a `button` `Part` with `pressed` from a signal and `states={{ pressed: { bg: 'accent' } }}` has the `accent` rule under `[aria-pressed="true"]` in the CSS file, and setting the signal true changes only its `aria-pressed` attribute.
- With `brandTokens`, `states={{ disabled: { fg: 'textSecondary' } }}` puts its rule under both `:disabled` and `[aria-disabled="true"]`, so a `menuitemradio` with `disabled` true matches it; `states={{ current: { weight: 'bold' } }}` matches a `gridcell` with `current: 'date'` and not one with `current` false.
- `states={{ pressed: { bg: 'accent' } }}` on a base element `Button` is a type error, asserted by `tsc --noEmit` over `conformance/`, which the package's `check` script runs (`vitest run` does not type-check).
- With `brandTokens`, `<Box p={{ base: '3', print: '0' }} direction="column">` puts a rule declaring `padding:var(--k-space-0)` in an `@media print` block after the `@media (min-width: 1024px)` block; a `breakpoint` token `print` is one E1807; `<Box media="screen">` has class `k-media-screen` and `keel.base` holds `@media print{.k-media-screen{display:none!important}}`, and with no `media` written the CSS holds no `k-media-`; `breakInside="avoid"` compiles to `break-inside:avoid`, and `breakInside="page"` is a type error.
- With color tokens `fg` `{ light: '#111111', dark: '#eeeeee' }` and `bg` `{ light: '#ffffff', dark: '#111111' }`, `<Box id="side" scheme="dark">` renders `data-k-scheme="dark"` on its element in server and client output and the CSS holds `:root [data-k-scheme="dark"]` declaring `color-scheme:dark` and `--k-color-fg:#eeeeee` under `@media screen`; with no `scheme` written, the CSS holds no ` [data-k-scheme=`; `compileStyles({ tokens, usages: [{ props: { scheme: 'dark' } }] })` gives `classes` `[[]]` and CSS holding `:root [data-k-scheme="light"]` and `:root [data-k-scheme="dark"]` under `@media screen`; with `brandTokens`, `<Box scheme="dark">` is one E1814 at the attribute with message `scheme="dark" needs schemes light and dark; the tokens have light only`.
- With `brandTokens` and `scale: { press: '0.97' }`, `ease: { out: 'cubic-bezier(0.2, 0, 0, 1)' }`, `<Button transition={{ props: ['bg', 'scale'], duration: 'fast', ease: 'out' }} states={{ active: { scale: 'press' } }}>` compiles to one class whose rule declares `transition` with `background-color var(--k-motion-fast) var(--k-ease-out)` and `scale var(--k-motion-fast) var(--k-ease-out)`, and a rule under `:active` declaring `scale:var(--k-scale-press)`; `props: ['w']` is a type error and, without types, one E1827 with message `transition on w lays out the page each frame; animate shift or scale`.
- `<Box animate={{ name: 'grow', ease: 'out', timeline: 'scroll' }}>` compiles to a rule inside `@supports (animation-timeline: scroll())` declaring `animation-timeline:scroll(root block)` and is no E1828; with `timeline: 'view', range: 'enter'` it declares `animation-timeline:view()` and `animation-range:entry`; `timeline` with `duration` or `iterations` is a type error.
- With `opacity: { dim: '0.6' }`, `<Box opacity="dim" states={{ hover: { opacity: '1' } }}>`, given `1: '1'`, has rules declaring `opacity:var(--k-opacity-dim)` and, under `:hover`, `opacity:var(--k-opacity-1)`; an `opacity` or `shift` token the tokens lack is E1801.
