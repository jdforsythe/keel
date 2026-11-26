---
"@keel/ui": minor
---

Event handler props (`Button` `onClick`, `Input` and `TextArea` `onInput`, `Select` and `Checkbox` `onChange`, a part's `onClick`, `onFocus`, `onBlur`, combobox `onInput` and `onDismiss`, `Host` `onEvent`) take a function returning `void` or `Promise<void>`: the runtime owns the promise, and its rejection reaches the nearest Boundary. A part's `onKey` may return a promise, which counts as handled; a slider's `onInput` and a radio's `onChange` are `Handler`s too.
