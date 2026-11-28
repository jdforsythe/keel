---
"@keel/std-headless": minor
---

Every widget callback (`Menu.onSelect`, `Listbox.onChange`, `Tabs.onChange`, `Combobox.onChange` and `onInput`, `Toaster.onDismiss`) is a `Handler` whose result goes back to the click or key, so an async callback's rejection reaches the Boundary.
