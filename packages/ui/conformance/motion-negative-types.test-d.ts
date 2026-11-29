// Negative type test (k.unsafe): type-checked by the package's `check`, never run, imported by no file.
// Clauses (parts of the Conformance bullets with `brandTokens` and `scale: { press: 0.97 }`, and of the `animate` timeline bullet): `props: [w]` is a type error; `timeline` with `duration` or `iterations` is a type error.
// Their run-time halves are packages/check/conformance/motion-e1827.test.ts and the compile case in motion-style-props.test.ts.
import { Box } from "@keel/ui";

export function conformanceMotionNegativeTypes(): void {
  // @ts-expect-error `w` is outside the nine props a `transition` may list
  Box({ transition: { props: ["w"], duration: "fast", ease: "out" } });
  // @ts-expect-error a scroll-driven `animate` takes no `duration`
  Box({ animate: { name: "grow", ease: "out", timeline: "scroll", duration: "fast" } });
  // @ts-expect-error a scroll-driven `animate` takes no `iterations`
  Box({ animate: { name: "grow", ease: "out", timeline: "view", iterations: 2 } });
}
