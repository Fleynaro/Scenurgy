import type { CockpitTelemetry } from "./telemetry";
import type { LampKind } from "./panel-geometry";
export const standby = 0.045;
type LampInputs = Pick<
  CockpitTelemetry,
  "boosting" | "contacts" | "controls" | "damage" | "threat" | "hull"
>;
/** Emission in units of authored lens chroma. Flight simulation time (seconds)
 * stops on pause. Untriggered warning circuits never pulse or invent an event. */
export function lampLevel(kind: LampKind, s: LampInputs, seconds: number): number {
  const pulse = (period: number) => 0.5 + 0.5 * Math.cos((2 * Math.PI * seconds) / period);
  switch (kind) {
    case "power":
      return s.hull > 0 ? 0.32 : standby;
    case "contact":
      return s.contacts.length ? 0.7 : standby;
    case "boost":
      return s.boosting ? 1.48 : standby;
    case "brake":
      return s.controls.brake ? 1.09 : standby;
    case "fire":
      return s.controls.fire ? 1.5 : standby;
    case "threat":
      return s.threat ? 0.31 + 1.2 * pulse(0.94) : standby;
    case "damage":
      return s.damage
        ? seconds - s.damage.time <= 2.4 || s.hull < 0.35
          ? 0.31 + 1.24 * pulse(1.15)
          : 0.47
        : standby;
  }
}
