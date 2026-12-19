import type { Vec3 } from "@scenurgy/contracts";

/** Survey-space origin, in source units. X is fore/aft, Y is the height at
 * the aft passage floor, and Z is the centre line across the mirrored fittings.
 * X=8816 anchors the fore/aft centre instead of baking the ship placement here. */
const surveyOrigin: Vec3 = [8816, -6912, -76];

/** Source units per room metre. The supplied exporter uses level units rather
 * than physical metres; 64 units gives a human-scale entrance and existing ship
 * installation envelope. Use one scale for floors, instruments and contact. */
export const grievousSourceUnitsPerMetre = 64;

/** Convert a reference point to the Levels basis (+Z bow, +Y up, +X right).
 * The X/Z exchange reflects handedness. Code that preserves source triangles
 * must reverse their winding once; primitive builders already work in room
 * space and must not flip a second time.
 * @param point - Original unposed source-world position, including node transform.
 * @returns Room-local position in metres, independent of exterior ship scale. */
export function grievousReferencePoint([x, y, z]: Vec3): Vec3 {
  const scale = grievousSourceUnitsPerMetre;
  return [(z - surveyOrigin[2]) / scale, (y - surveyOrigin[1]) / scale, (x - surveyOrigin[0]) / scale];
}

/** Reorient an authored normal or direction without applying point offsets.
 * The uniform positive scale has no effect after normalization; a unit source
 * normal stays a unit normal. An indexed importer separately reverses winding.
 * @param direction - Direction in source axes, without a position offset.
 * @returns Same length and relative bearing in room axes. */
export function grievousReferenceDirection([x, y, z]: Vec3): Vec3 {
  return [z, y, x];
}

/** Room-local aft rim, from the real door head to the walkable threshold.
 * x is the positive half-width, y is measured up from the aft floor. The
 * last point is the threshold centre; its y=0 is the surveyed deck plane.
 * Mirror this ordered half-perimeter to get the complete convex throat.
 * The rim station includes the original 3 cm return outside the rear skin. */
export const grievousAftPortal = {
  station: -10.56125,
  half: [
    [0, 2.53],
    [2.17, 2.53],
    [2.43, 2.53],
    [2.47, 2.47],
    [2.47, 1.47],
    [2.47, 0.06],
    [2.43, 0],
    [2.17, 0],
    [0, 0],
  ],
} as const;
