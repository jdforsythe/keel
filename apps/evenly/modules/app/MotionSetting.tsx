import type { Ctx } from "@keel/ctx";
import { type Infer, s } from "@keel/schema";
import { Checkbox, appearance } from "@keel/ui";

export const Props = s.object({ id: s.string() });

export default function MotionSetting(props: Infer<typeof Props>, ctx: Ctx) {
  const a = appearance(ctx);
  return (
    <Checkbox
      id={props.id}
      label="Reduce motion"
      checked={a.motion() === "reduce"}
      onChange={(on) => a.set({ motion: on ? "reduce" : "system" })}
    />
  );
}
