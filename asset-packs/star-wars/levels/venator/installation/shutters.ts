import type { MechanismManifest, MechanismOutput } from "@scenurgy/asset-sdk/mechanisms";
import { metres } from "../../../spacecraft/ships/cruiser/mesh";
import type { VenatorRefitParameters } from "../../../spacecraft/ships/venator/refit";
import { takeUp, well } from "../../../spacecraft/ships/venator/refit-deck";

/** @param p - Validated inspection dimensions and initial shutter position.
 * @returns A single reversible drive. Left and right locking shoes translate
 * outwards while each articulated rolling panel retracts into its own fixed
 * cassette. A stripe of ribs uses exactly its panel's affine transform.
 *
 * Coordinates are authored in the 1 km drawing frame, then converted once
 * using the skin writer's physical beam factor. At fraction f the exposed
 * width is drum - shoe - f * lip. Keeping this strictly positive makes an
 * open preset reversible and keeps inverse-transposed normals well defined.
 * There is no command to move the entire ship, guide, or underlying room.
 */
export function flightDeckDoors(p: VenatorRefitParameters): MechanismManifest {
  const outputs: MechanismOutput[] = [];
  const span = takeUp.drum - takeUp.shoe;
  for (const side of [-1, 1]) {
    const prefix = side < 0 ? "port" : "starboard";
    outputs.push({
      kind: "translate",
      part: prefix + "Leaf",
      delta: metres(p, [side * well.lip, 0, 0]),
    });
    for (const component of ["Roll", "Ribs"])
      outputs.push({
        kind: "axialScale",
        part: prefix + component,
        anchor: metres(p, [side * takeUp.drum, 0, 0]),
        axis: [1, 0, 0],
        initialScale: 1,
        finalScale: (span - well.lip) / span,
      });
  }
  return {
    schemaVersion: 1,
    controls: [
      {
        id: "mainHangarDoors",
        label: "Main hangar doors",
        initial: p.bayOpening / 100,
        durationTicks: 240,
        outputs,
      },
    ],
  };
}
