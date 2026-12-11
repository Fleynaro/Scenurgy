import { canonicalHash, deriveSeedDigest, freezeData, parseDurableId } from "@scenurgy/contracts";
import type { WorldSeed } from "@scenurgy/contracts";
import type { SubtractiveVolume } from "@scenurgy/nature-pack";

/** A complete, bounded reference read: raised substrate extends across the NE quadrant and the
 * protected rock pillar is present before *any* request. Its geometry never turns to fit a path. */
export const steppedGroundProfile = freezeData({
  version: "survey:stepped-ground/v1",
  frame: parseDurableId("rock:surface", ""),
  size: [12, 9, 12],
  originMm: [0, -2000, 0],
  cellMm: 1000,
  raisedFrom: [5, 5],
  riseCells: 6,
  protectedXZ: { min: [5, 5], max: [7, 7] },
  floorChoices: [2, 3],
} as const);
export type RockSurvey = Omit<SubtractiveVolume, "voids">;

/** @param seed - Retained World seed; determines an immutable vertical datum, not which passage to make.
 * @returns Complete input columns and exclusive protected rock in local cells. The physical
 * materializer must still read its own actual exterior, aperture, supported floor and roof. */
export async function readSteppedGround(seed: WorldSeed): Promise<RockSurvey> {
  const p = steppedGroundProfile;
  const draw = await deriveSeedDigest(seed, {
    feature: "reference/substrate",
    providerVersion: p.version,
    purpose: "vertical-datum",
    candidate: "one-section",
  });
  const floor = 2 + (parseInt(draw.slice(0, 2), 16) % 2);
  const columns = Array.from(
    { length: p.size[0] * p.size[2] },
    (_, i) =>
      floor +
      (i % p.size[0] >= p.raisedFrom[0] && Math.floor(i / p.size[0]) >= p.raisedFrom[1]
        ? p.riseCells
        : 0),
  );
  const keep = p.protectedXZ;
  const result = {
    frame: p.frame,
    originMm: p.originMm,
    size: p.size,
    cellMm: p.cellMm,
    columns,
    protected: [
      {
        min: [keep.min[0], floor, keep.min[1]],
        max: [keep.max[0], floor + 4, keep.max[1]],
      } as const,
    ],
    protectedComplete: true,
  };
  return { ...result, sourcePin: await canonicalHash([p.version, seed, result]) };
}
