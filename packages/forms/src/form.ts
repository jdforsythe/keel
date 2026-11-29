import { quiet } from "@keel/ctx/internal";
import { batch, owner, signal } from "@keel/reactive";
import { kernelEffect as effect } from "@keel/reactive/internal";
import { formHandle } from "@keel/router/internal";
import { type Infer, type ObjectSchema, type Result, type SchemaError, pathToString } from "@keel/schema";
import { asSchemaValue } from "../unsafe/asSchemaValue.ts";
import type { Bindable } from "./internal/Bindable.ts";
import type { Reading } from "./internal/Reading.ts";
import { claimFormId } from "./internal/claimFormId.ts";
import { coerceText } from "./internal/coerceText.ts";
import { describedBy } from "./internal/describedBy.ts";
import { documentOrder } from "./internal/documentOrder.ts";
import { edited } from "./internal/edited.ts";
import { fieldMessages } from "./internal/fieldMessages.ts";
import { fieldPathError } from "./internal/fieldPathError.ts";
import { formatValue } from "./internal/formatValue.ts";
import { getAt } from "./internal/getAt.ts";
import { issueMessages } from "./internal/issueMessages.ts";
import { markDefault } from "./internal/markDefault.ts";
import { nodeAt } from "./internal/nodeAt.ts";
import { piiClassAt } from "./internal/piiClassAt.ts";
import { readElement } from "./internal/readElement.ts";
import { setAt } from "./internal/setAt.ts";
import { shapeHash } from "./internal/shapeHash.ts";
import { splitPath } from "./internal/splitPath.ts";
import { unwrap } from "./internal/unwrap.ts";
import { withDefaults } from "./internal/withDefaults.ts";
import { withUnmapped } from "./internal/withUnmapped.ts";
import { without } from "./internal/without.ts";
import type { DeepPartial } from "./types/DeepPartial.ts";
import type { Field } from "./types/Field.ts";
import type { FieldIssue } from "./types/FieldIssue.ts";
import type { FieldPath } from "./types/FieldPath.ts";
import type { FormState } from "./types/FormState.ts";
import type { PathValue } from "./types/PathValue.ts";
import type { Unbranded } from "./types/Unbranded.ts";

type Messages = Readonly<Record<string, string>>;

/**
 * Create form state in the calling scope (k.forms). Field ids are `<formId>:<path>`; formId is `options.id` or a hash of the schema shape, never a process counter. Signals belong to the current scope (none: E1203);
 * bound elements unbind when the scope that called `bind` is disposed.
 */
export function form<S extends ObjectSchema<object>, T extends object = Infer<S>>(
  schema: ObjectSchema<T> & S,
  options: {
    readonly initial?: DeepPartial<NoInfer<T>>;
    readonly id?: string;
    /** A field's error text for each issue; without it, English from the rule and constraint (k.forms Validation). */
    readonly issueText?: (issue: FieldIssue) => string;
  } = {},
): FormState<T> {
  const typed: ObjectSchema<T> = schema;
  const root = typed.node;
  const initial = withDefaults(root, options.initial ?? {});
  const formId = claimFormId(options.id ?? `form-${shapeHash(root)}`);

  const vals = signal<unknown>(initial);
  const raw = signal<Messages>({});
  const errs = signal<Messages>({});
  const touchedPaths = signal<ReadonlySet<string>>(new Set());
  const pendingSignal = signal(false);
  const shown = new Set<string>();
  const known = new Set<string>();
  const bound = new Map<string, Set<Bindable>>();

  const candidate = (): unknown => {
    let c = vals.get();
    for (const [p, text] of Object.entries(raw.get())) c = setAt(root, c, splitPath(p), text);
    return withDefaults(root, c);
  };
  const setErrors = (next: Messages): void => {
    for (const p of Object.keys(next)) shown.add(p);
    errs.set(next);
  };
  const validateField = (path: string): void => {
    const parsed = typed.parse(candidate());
    // Only this field's issues (its own, an ancestor's, the root's), so `issueText` sees no other field's.
    const mine = parsed.ok
      ? []
      : parsed.error.data.issues.filter((i) => {
          const key = pathToString(i.path);
          return key === "" || key === path || path.startsWith(`${key}.`);
        });
    const message = mine.length === 0 ? undefined : issueMessages(root, mine, [path], options.issueText)[path];
    const current = errs.get();
    if (message !== undefined) {
      shown.add(path);
      if (current[path] !== message) errs.set({ ...current, [path]: message });
    } else if (Object.hasOwn(current, path)) errs.set(without(current, path));
  };
  const validateAll = (): Result<T, SchemaError> => {
    const parsed = typed.parse(candidate());
    setErrors(
      parsed.ok ? {} : withUnmapped(issueMessages(root, parsed.error.data.issues, known, options.issueText), known),
    );
    return parsed;
  };
  const focusFirstInvalid = (): void => {
    const current = errs.get();
    const els = [...bound]
      .filter(([p]) => Object.hasOwn(current, p))
      .flatMap(([, set]) => [...set])
      .filter((el) => el.isConnected);
    // Kernel focus, not user input: not reported to ctx observers (rfc:0070).
    quiet(() => els.sort(documentOrder)[0]?.focus());
  };
  const reset = (): void =>
    batch(() => {
      vals.set(initial);
      raw.set({});
      errs.set({});
      touchedPaths.set(new Set());
      shown.clear();
    });

  const makeField = <V>(path: string): Field<V> => {
    const segs = splitPath(path);
    const node = segs.length === 0 ? undefined : nodeAt(root, segs);
    if (node === undefined) throw fieldPathError(path);
    known.add(path);
    const pii = piiClassAt(root, segs);
    let id = `${formId}:${path}`;
    let errorId = `${id}:error`;
    const write = (r: Reading): void =>
      batch(() => {
        const current = raw.get();
        if (r.kind === "raw") {
          vals.set(setAt(root, vals.get(), segs, undefined));
          if (current[path] !== r.text) raw.set({ ...current, [path]: r.text });
        } else {
          if (Object.hasOwn(current, path)) raw.set(without(current, path));
          vals.set(setAt(root, vals.get(), segs, r.kind === "value" ? r.value : undefined));
        }
        if (shown.has(path)) validateField(path);
      });
    const blur = (): void =>
      batch(() => {
        const t = touchedPaths.get();
        if (!t.has(path)) touchedPaths.set(new Set([...t, path]));
        validateField(path);
      });
    const sync = (el: Bindable): void => {
      const text = raw.get()[path];
      const v = getAt(vals.get(), segs);
      if (el instanceof HTMLInputElement && (el.type === "checkbox" || el.type === "radio")) {
        const boolean = el.type === "checkbox" && unwrap(node).kind === "boolean";
        el.checked = boolean ? v === true : v !== undefined && formatValue(v) === el.value;
        return;
      }
      if (text !== undefined) {
        if (el.value !== text) el.value = text;
        return;
      }
      const shownNow = readElement(el, node);
      if (shownNow?.kind === "value" && Object.is(shownNow.value, v)) return;
      if (shownNow?.kind === "absent" && v === undefined) return;
      el.value = formatValue(v);
    };
    const aria = (el: Bindable): void => {
      const invalid = errs.get()[path] !== undefined;
      if (invalid) el.setAttribute("aria-invalid", "true");
      else el.removeAttribute("aria-invalid");
      describedBy(el, errorId, invalid);
    };
    return {
      name: path,
      get id() {
        return id;
      },
      get errorId() {
        return errorId;
      },
      value: () => asSchemaValue<V | undefined>(getAt(vals.get(), segs)),
      error: () => errs.get()[path],
      touched: () => touchedPaths.get().has(path),
      set: (v) => write(v === undefined ? { kind: "absent" } : { kind: "value", value: v }),
      blur,
      bind: (el) => {
        el.name = path;
        // A control bound to personal data says so; the ctx observer then masks it as a password (k.privacy).
        if (pii !== undefined) el.setAttribute("data-k-pii", pii);
        if (!(el instanceof HTMLInputElement && el.type === "radio")) {
          // An id already on the element wins over the counter-derived one (D19); errorId follows it.
          if (el.id === "") el.id = id;
          else {
            id = el.id;
            errorId = `${id}:error`;
          }
        }
        const els = bound.get(path) ?? new Set<Bindable>();
        els.add(el);
        bound.set(path, els);
        const onInput = (): void => {
          const r = readElement(el, node);
          if (r !== undefined) write(r);
        };
        el.addEventListener("input", onInput);
        el.addEventListener("blur", blur);
        // A control the user changed before bind (server HTML, then edits before the runtime loaded) keeps that
        // value: the field takes it, and its markup default stays the server's. The take is an effect declaring the
        // field's signals, run untracked in the binding's scope, so it is no undeclared write when `bind` runs inside
        // another computation (a structural op building its branch at resume): it runs at once, or in the commit
        // that op's build is part of, before the effects below read the field.
        let first = !edited(el);
        const home = owner();
        if (!first && home !== undefined) effect(() => home.run(onInput), { writes: [vals, raw, errs] });
        else if (!first) onInput();
        const effects = [
          effect(() => {
            sync(el);
            // The first render's value is also the markup default: server HTML shows it; later writes, the user's
            // included, change the property only. An `s.secret` field writes none.
            if (first && unwrap(node).kind !== "secret") markDefault(el);
            first = false;
          }),
          effect(() => aria(el)),
        ];
        let done = false;
        const unbind = (): void => {
          if (done) return;
          done = true;
          el.removeEventListener("input", onInput);
          el.removeEventListener("blur", blur);
          for (const e of effects) e.dispose();
          els.delete(el);
          if (els.size === 0 && bound.get(path) === els) bound.delete(path);
        };
        owner()?.onDispose(unbind);
        return unbind;
      },
    };
  };

  return {
    field: <P extends FieldPath<T> | (string & {})>(
      path: string extends P ? P : P & FieldPath<T>,
    ): Field<string extends P ? unknown : Unbranded<PathValue<T, P & string>>> =>
      makeField<string extends P ? unknown : Unbranded<PathValue<T, P & string>>>(path),
    values: () => asSchemaValue<DeepPartial<T>>(vals.get()),
    errors: () => errs.get(),
    pending: () => pendingSignal.get(),
    reset,
    // The `<Form form>` seam, keyed by a symbol so it is not public API (RFC 0045).
    [formHandle]: {
      setPending: (v) => pendingSignal.set(v),
      validate: () =>
        batch(() => {
          const r = validateAll();
          if (!r.ok) focusFirstInvalid();
          return r;
        }),
      restore: (values, errors) => {
        // Called while its `<Form>` renders: an effect declaring the form's signals, run untracked in the caller's
        // scope, as `bind` takes an edited control, so the writes are no undeclared ones (E1201).
        const apply = (): void =>
          batch(() => {
            let v = vals.get();
            let r = raw.get();
            for (const [path, sent] of Object.entries(values)) {
              const segs = splitPath(path);
              const node = segs.length === 0 || typeof sent !== "string" ? undefined : nodeAt(root, segs);
              if (node === undefined || typeof sent !== "string") continue;
              const read = coerceText(node, sent);
              if (read.kind === "raw") r = { ...r, [path]: read.text };
              else v = setAt(root, v, segs, read.kind === "value" ? read.value : undefined);
            }
            vals.set(v);
            raw.set(r);
            setErrors(errors);
          });
        const home = owner();
        if (home === undefined) apply();
        else effect(() => home.run(apply), { writes: [vals, raw, errs] });
      },
      onResult: (result) => {
        if (result.ok) reset();
        else if (result.error.code === "keel.fields") setErrors(fieldMessages(result.error.data));
      },
    },
  };
}
