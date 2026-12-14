import { useSyncExternalStore } from "react";
import { endpointNames, nextPartTarget } from "./selected-target";
import type { InteractionPlayer } from "./player";

type Control = NonNullable<ReturnType<InteractionPlayer["controlForPart"]>>;

/** @param props - Existing live actuator for this exact resident occurrence.
 * @returns A quick command, reflecting the requested endpoint without rerendering
 * during every simulation tick. The full Interact panel still exposes precise travel. */
function BoundPartAction({
  player,
  control,
  place,
}: {
  readonly player: InteractionPlayer;
  readonly control: Control;
  readonly place: "preview" | "inspector";
}) {
  // While moving, use the requested destination so another click can reverse
  // the stroke immediately. A stopped partial position is also its target.
  const target = useSyncExternalStore(player.subscribe, () => player.read(control).target);
  const pulse = "pulse" in control;
  const next = pulse ? { label: "Preview", value: 1 } : nextPartTarget(control.stops, target);
  if (!next) return null;
  const label =
    pulse || (control.stops && !("kind" in control))
      ? next.label
      : endpointNames(control)[next.value === 1 ? 1 : 0];
  return (
    <button
      className="selected-part-action"
      data-place={place}
      title={"Operate " + control.label + " without rebuilding the model"}
      onClick={() => {
        player.target(control, next.value);
      }}
    >
      {label} · {control.label}
    </button>
  );
}

/** @param props - Exact selected geometry owner and resident viewer lease.
 * @returns A command in the requested surface only when this part actually
 * participates in an admitted mechanism or practical circuit. */
export function SelectedPartAction({
  player,
  part,
  place,
}: {
  readonly player?: InteractionPlayer | undefined;
  readonly part: string;
  readonly place: "preview" | "inspector";
}) {
  const control = player?.controlForPart(part);
  return player && control ? (
    <BoundPartAction player={player} control={control} place={place} />
  ) : null;
}
