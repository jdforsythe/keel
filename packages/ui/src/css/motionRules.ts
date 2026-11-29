import { isRecord } from "../internal/isRecord.ts";
import { motionClass } from "../internal/motionClass.ts";
import type { motionKinds } from "../internal/motionKinds.ts";
import { varName } from "../internal/varName.ts";
import type { TokenGroup } from "../types/TokenGroup.ts";
import type { Tokens } from "../types/Tokens.ts";

type Kind = (typeof motionKinds)[number];

/** The CSS property each prop a `transition` may list animates (k.aria Motion); `border` its color only. */
const TRANSITIONS: Readonly<Record<string, string>> = {
  opacity: "opacity",
  shift: "translate",
  scale: "scale",
  rotate: "rotate",
  bg: "background-color",
  fg: "color",
  shadow: "box-shadow",
  radius: "border-radius",
  border: "border-color",
};
const RANGES: Readonly<Record<string, string>> = { entry: "entry", exit: "exit", cover: "cover", contain: "contain" };
const DIRECTIONS = ["normal", "reverse", "alternate"];
const FILLS = ["none", "forwards", "backwards", "both"];
/** The rows one commit's stagger reaches: the n-th row from 0 starts `n × stagger` after its delay, n at most 11. */
const STAGGER_ROWS = 11;

const fail = (code: string, message: string): Error => Object.assign(new Error(message), { code });

/** The custom property of token `name` in `group`, or E1801 naming the prop's field when the tokens lack it. */
function ref(tokens: Tokens, group: TokenGroup, kind: string, field: string, name: unknown): string {
  const held = isRecord(tokens[group]) && typeof name === "string" && Object.hasOwn(tokens[group], name);
  if (!held) throw fail("E1801", `${kind} ${field}=${JSON.stringify(name).slice(0, 40)} is not a ${group} token`);
  return `var(${varName(group, String(name))})`;
}

/**
 * E1827 for a `transition` entry outside the nine props (k.aria Rules), whose message names it; a type error too.
 * A list of 1 to 9 distinct props passes.
 */
function transitionProps(v: unknown): string[] {
  const props = Array.isArray(v) ? v.map(String) : [];
  const bad = props.find((p) => TRANSITIONS[p] === undefined);
  if (bad !== undefined)
    throw fail("E1827", `transition on ${bad.slice(0, 40)} lays out the page each frame; animate shift or scale`);
  if (props.length < 1 || props.length > 9 || new Set(props).size !== props.length)
    throw fail("E1827", "transition lists 1 to 9 distinct props");
  return props;
}

/** The longhands of an animation of keyframes `name` for `duration`, `ease` and `delay` (k.motion Animations). */
function playing(tokens: Tokens, kind: string, v: Readonly<Record<string, unknown>>, timed: boolean): string[] {
  const out = [
    `animation-name:${ref(tokens, "keyframes", kind, "name", v.name)}`,
    `animation-timing-function:${ref(tokens, "ease", kind, "ease", v.ease)}`,
  ];
  if (timed) {
    out.push(`animation-duration:${ref(tokens, "motion", kind, "duration", v.duration)}`);
    out.push(`animation-delay:${v.delay === undefined ? "0s" : ref(tokens, "motion", kind, "delay", v.delay)}`);
  }
  return out;
}

/** The `animate` declarations, and whether they sit in `@supports (animation-timeline: scroll())`. */
function animate(tokens: Tokens, v: Readonly<Record<string, unknown>>): { body: string[]; scroll: boolean } {
  const fill = v.fill === undefined ? "both" : String(v.fill);
  if (!FILLS.includes(fill))
    throw fail("E1801", `animate fill=${JSON.stringify(v.fill).slice(0, 40)} is not one of ${FILLS.join(" ")}`);
  if (v.timeline === "scroll" || v.timeline === "view") {
    const range = RANGES[v.range === undefined ? "cover" : String(v.range)];
    if (range === undefined)
      throw fail(
        "E1801",
        `animate range=${JSON.stringify(v.range).slice(0, 40)} is not one of entry exit cover contain`,
      );
    const body = [...playing(tokens, "animate", v, false), `animation-fill-mode:${fill}`, "animation-duration:auto"];
    body.push(v.timeline === "scroll" ? "animation-timeline:scroll(root block)" : "animation-timeline:view()");
    if (v.timeline === "view") body.push(`animation-range:${range}`);
    return { body, scroll: true };
  }
  const n = v.iterations ?? 1;
  const count =
    n === "infinite"
      ? "infinite"
      : typeof n === "number" && Number.isInteger(n) && n >= 1 && n <= 100
        ? String(n)
        : undefined;
  if (count === undefined)
    throw fail("E1801", `animate iterations=${JSON.stringify(n).slice(0, 40)} is not 1 to 100 or infinite`);
  const direction = v.direction === undefined ? "normal" : String(v.direction);
  if (!DIRECTIONS.includes(direction))
    throw fail(
      "E1801",
      `animate direction=${JSON.stringify(v.direction).slice(0, 40)} is not one of ${DIRECTIONS.join(" ")}`,
    );
  const body = [
    ...playing(tokens, "animate", v, true),
    `animation-iteration-count:${count}`,
    `animation-direction:${direction}`,
    `animation-fill-mode:${fill}`,
  ];
  return { body, scroll: false };
}

/**
 * The rules of one motion prop's value (k.aria Motion, k.runtime Motion) under its class: a `transition` declaring
 * `transition` for each listed prop; an `animate` declaring the animation longhands, in `@supports` with a timeline;
 * an `enter` or `exit` applying only with `data-k-entering` or `data-k-exiting`, with a rule per stagger row. Throws
 * E1801 for a token the tokens lack and E1827 for a layout prop in a `transition`. With `selector` (a `base` role's,
 * k.ui Base) the rules sit under it instead of the class.
 */
export function motionRules(
  tokens: Tokens,
  kind: Kind,
  v: Readonly<Record<string, unknown>>,
  selector?: string,
): { cls: string; rules: string[] } {
  const cls = motionClass(kind, v);
  const on = selector ?? `.${cls}`;
  if (kind === "transition") {
    const props = transitionProps(v.props);
    const dur = ref(tokens, "motion", kind, "duration", v.duration);
    const ease = ref(tokens, "ease", kind, "ease", v.ease);
    const delay = v.delay === undefined ? "" : ` ${ref(tokens, "motion", kind, "delay", v.delay)}`;
    const each = props.map((p) => `${TRANSITIONS[p] ?? p} ${dur} ${ease}${delay}`);
    return { cls, rules: [`${on}{transition:${each.join(",")}}`] };
  }
  if (kind === "animate") {
    const { body, scroll } = animate(tokens, v);
    const rule = `${on}{${body.join(";")}}`;
    return { cls, rules: [scroll ? `@supports (animation-timeline: scroll()){\n${rule}\n}` : rule] };
  }
  const attr = kind === "enter" ? "data-k-entering" : "data-k-exiting";
  const sel = `${on}[${attr}]`;
  const rules = [`${sel}{${[...playing(tokens, kind, v, true), "animation-fill-mode:both"].join(";")}}`];
  if (kind === "enter" && v.stagger !== undefined) {
    const step = ref(tokens, "motion", kind, "stagger", v.stagger);
    const delay = v.delay === undefined ? "0s" : ref(tokens, "motion", kind, "delay", v.delay);
    for (let n = 1; n <= STAGGER_ROWS; n++)
      rules.push(`${sel}[data-k-stagger="${n}"]{animation-delay:calc(${delay} + ${n} * ${step})}`);
  }
  return { cls, rules };
}
