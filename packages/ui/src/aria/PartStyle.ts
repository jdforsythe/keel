import type { Computed } from "@keel/reactive";
import type { MotionProps } from "../types/MotionProps.ts";
import type { StyleValues } from "../types/StyleValues.ts";
import type { PartState } from "./PartState.ts";

/** The style and motion props of a part: what `Part` takes, and what a stdlib component's `styles` holds per part. */
export type PartStyle<D = Computed<string>> = StyleValues<D> &
  MotionProps & {
    readonly states?: { readonly [S in PartState]?: StyleValues<D> };
    /** A `look` token set (k.ui), read at build. */
    readonly look?: string;
  };
