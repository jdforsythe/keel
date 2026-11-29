import type { MotionLiteral } from "@keel/check";
import type { Tokens } from "@keel/ui";
import { compileStyles } from "@keel/ui/css";

type Kind = "animate" | "transition";
type Field = { readonly key: string; readonly values: (t: Tokens) => readonly string[]; readonly list?: boolean };

const names = (group: "keyframes" | "motion" | "ease") => (t: Tokens) => Object.keys(t[group] ?? {});
const optional = (f: (t: Tokens) => readonly string[]) => (t: Tokens) => ["", ...f(t)];
const fixed = (values: readonly string[]) => () => values;
const ITERATIONS = ["", "infinite", ...Array.from({ length: 100 }, (_, i) => String(i + 1))];
/** What a `transition` may list (k.aria Motion). */
const PROPS = ["opacity", "shift", "scale", "rotate", "bg", "fg", "shadow", "radius", "border"];

/** Each motion prop's fields in the order its class key lists them (`@keel/ui`'s `motionClass`), and what each may hold. */
const FIELDS: Readonly<Record<Kind, readonly Field[]>> = {
  transition: [
    { key: "props", values: fixed(PROPS), list: true },
    { key: "duration", values: names("motion") },
    { key: "ease", values: names("ease") },
    { key: "delay", values: optional(names("motion")) },
  ],
  animate: [
    { key: "name", values: names("keyframes") },
    { key: "duration", values: optional(names("motion")) },
    { key: "ease", values: names("ease") },
    { key: "delay", values: optional(names("motion")) },
    { key: "iterations", values: fixed(ITERATIONS) },
    { key: "direction", values: fixed(["", "normal", "reverse", "alternate"]) },
    { key: "fill", values: fixed(["", "none", "forwards", "backwards", "both"]) },
    { key: "timeline", values: fixed(["", "scroll", "view"]) },
    { key: "range", values: fixed(["", "entry", "exit", "cover", "contain"]) },
  ],
};

/** A field value as a class key writes it once hashed: every character but a letter or digit is `_`. */
const mangle = (s: string): string => s.replace(/[^A-Za-z0-9]/g, "_");

/** Every value whose mangled class key is `text`, field by field. */
function decode(tokens: Tokens, fields: readonly Field[], text: string): MotionLiteral[] {
  const out: MotionLiteral[] = [];
  const walk = (i: number, pos: number, acc: Record<string, string | number | readonly string[]>): void => {
    const field = fields[i];
    if (field === undefined) return;
    const last = i === fields.length - 1;
    const take = (value: string | number | readonly string[], m: string): void => {
      const next = { ...acc };
      if (m !== "") next[field.key] = value;
      if (last) {
        if (text.slice(pos) === m) out.push(next);
      } else if (text.startsWith(`${m}_`, pos)) walk(i + 1, pos + m.length + 1, next);
    };
    if (field.list === true) {
      // 1 to 9 distinct props joined by `.`, which a class key writes `_` too.
      const lists = (from: readonly string[]): void => {
        for (const p of PROPS) {
          if (from.includes(p)) continue;
          const list = [...from, p];
          const m = list.join("_");
          if (!text.startsWith(m, pos)) continue;
          take(list, m);
          if (list.length < PROPS.length) lists(list);
        }
      };
      lists([]);
      return;
    }
    for (const v of field.values(tokens)) {
      const value = field.key === "iterations" && v !== "" && v !== "infinite" ? Number(v) : v;
      take(value, mangle(v));
    }
  };
  walk(0, 0, {});
  return out;
}

const memo = new WeakMap<Tokens, Map<string, MotionLiteral | null>>();

/**
 * The `animate` or `transition` value a motion class (`k-animate-…`, `k-transition-…`) was compiled from with
 * `tokens`, or `undefined`: its key decoded against the tokens' names, and each reading confirmed by compiling it
 * (`compileStyles`, the compiler's own class names) to the same class.
 */
export function motionOfClass(tokens: Tokens, cls: string): { kind: Kind; value: MotionLiteral } | undefined {
  const kind: Kind | undefined = cls.startsWith("k-animate-")
    ? "animate"
    : cls.startsWith("k-transition-")
      ? "transition"
      : undefined;
  if (kind === undefined) return undefined;
  const seen = memo.get(tokens) ?? new Map<string, MotionLiteral | null>();
  memo.set(tokens, seen);
  const hit = seen.get(cls);
  if (hit !== undefined) return hit === null ? undefined : { kind, value: hit };
  const body = cls.slice(`k-${kind}-`.length);
  const cut = body.lastIndexOf("_");
  const found =
    cut < 0
      ? undefined
      : decode(tokens, FIELDS[kind], body.slice(0, cut)).find((value) => {
          try {
            return compileStyles({ tokens, usages: [{ props: { [kind]: value } }] }).classes[0]?.includes(cls);
          } catch {
            return false;
          }
        });
  seen.set(cls, found ?? null);
  return found === undefined ? undefined : { kind, value: found };
}
