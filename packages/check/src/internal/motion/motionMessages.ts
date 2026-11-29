import { str } from "../str.ts";

type Data = Readonly<Record<string, string | number>> | undefined;

/** The messages of E1828, E1829 and E1830 (k.motion-rules Checks) from their findings' data, for `keel check` and the render check alike. */
export const motionMessages: Readonly<Record<"E1828" | "E1829" | "E1830", (data: Data) => string>> = {
  E1828: (d) => {
    const s = str(d, "seconds");
    return `animation "${str(d, "name")}" plays ${s === "" ? "without end" : `${s} s`} with no paused control`;
  },
  E1829: (d) =>
    `${str(d, "prop")} moves for ${str(d, "reduced")} under reduced motion; give "${str(d, "duration")}" reduced 0ms`,
  E1830: (d) =>
    `animation "${str(d, "name")}" flashes ${str(d, "rate")} times a second; at most 3: slow "${str(d, "duration")}" to ${str(d, "least")}ms or more`,
};
