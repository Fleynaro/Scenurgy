import type { FixtureBinding } from "../../shared/flight-fixtures";
import { driveParts } from "./drives";
import { stations, type ShoulderId } from "./refit-skin";

/** Stable identities from the same drawings as the pick and support trees.
 * Fleet distance drops both riders, never their rigid parent or score. */
export const venatorFixtures: readonly FixtureBinding[] = [
  ...driveParts.map((id) => ({ id, kind: "drive" as const })),
  ...(["port", "starboard"] as const).flatMap((side) =>
    stations.map((station) => {
      const id: ShoulderId = `${side}Turret${station}`;
      return {
        id,
        kind: "station" as const,
        members: [id + "Tilt", id + "Slide"],
        // The fine drawing and the Far housing both own their authentic strip.
        indicators: [id + "Tilt"],
      };
    }),
  ),
];
