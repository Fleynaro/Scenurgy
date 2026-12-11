import type { DurableId, Vec3 } from "@scenurgy/contracts";
import type { SolidRayResult } from "../../../apps/client/physics/physical-ray";
import type { ContactQueries } from "../physics/native-contact-chamber";

/** Independent reference chamber in right-handed site metres. None of these probes import the
 * deck builder, approach compiler, route specialist, reported widths or support evidence. */
export const crossingChamber = {
  covered: { min: [0, -8, 0], max: [64, 16, 64] },
  profile: { radius: 0.35, height: 1.8, maxDistance: 36, endpointError: 1e-5 },
} as const;

/** The public receipt identifies the installed solids. The passive river is deliberately absent. */
export interface CrossingOwners {
  readonly land: DurableId;
  readonly west: DurableId;
  readonly bridge: DurableId;
  readonly east: DurableId;
}

/** @param q - Actual native queries over all of the simultaneously installed contact layers.
 * @param ids - Accepted command bindings, including the terrain beneath the paving.
 * @returns Physically measured, seed-dependent walking height. A high vertical ray on the west
 * street establishes the datum, rather than trusting the planner's deckMm or any actor Y. */
export function surveyCrossingDatum(q: ContactQueries, ids: CrossingOwners): number {
  const down = (x: number, z: number, owner: DurableId, from = 15.75) => {
    const hit = q.ray([x, from, z], [x, -7.75, z]);
    if (hit.kind !== "Hit" || hit.owner !== owner)
      throw Error(`No native ${owner} at X=${String(x)}, Z=${String(z)}: ${JSON.stringify(hit)}`);
    return hit.position[1];
  };
  const floor = down(1, 32, ids.west);
  // Bench and street elevations are measured separately on BOTH banks. This checks the
  // finished offset; the full slab/terrain bearing footprint is the geometric verifier's job.
  for (const [x, owner] of [
    [1, ids.west],
    [35, ids.east],
  ] as const) {
    const path = down(x, 32, owner);
    const bank = down(x, 35, ids.land);
    if (Math.abs(path - floor) > 1e-4 || Math.abs(path - bank - 0.125) > 1e-4)
      throw Error(`Unlevel or unsupported native bank paving at X=${String(x)}`);
  }
  // Start below the deepest beam: transverse ties under a perfectly sound deck are solids,
  // not a river bed. Passive water is not a walkable contact surface in this fixture.
  if (floor - down(16, 32, ids.land, floor - 1.5) < 2)
    throw Error("No independent native channel beneath the bridge");
  // Cast up against the deep ends *and* the shallower suspended slab. Looking only at the
  // deck top cannot distinguish an unsupported sheet from this edition's actual construction.
  // Choose the in-channel station between transverse ties, outside the negative gap fixture.
  for (const [x, underside] of [
    [3, floor - 1.25],
    [29, floor - 1.25],
    [15.25, floor - 0.25],
  ] as const) {
    for (const z of [31.125, 32.875]) {
      const hit = q.ray([x, underside - 0.07, z], [x, underside + 0.07, z]);
      if (
        hit.kind !== "Hit" ||
        hit.owner !== ids.bridge ||
        Math.abs(hit.position[1] - underside) > 1e-4 ||
        hit.normal[1] > -0.99
      )
        throw Error(
          `Unproved physical bearing/span underside at X=${String(x)}, Z=${String(z)}: ${JSON.stringify(hit)}`,
        );
    }
  }
  return floor;
}

/** @param q - Frozen native contact chamber, no navigation or precomputed route.
 * @param floor - Finished height measured by an independent vertical ray, in metres.
 * @param offsets - Independent lateral centre positions about Z32, in metres.
 * @returns Outbound and return swept-volume contacts. Each cast travels 34 m uninterrupted
 * across BOTH end joints; there is no reset or teleport on either side of a seam. A 10 mm
 * sole skin keeps legitimate standing contact from being interpreted as a blocked centreline.
 * Real foot support is a separate, mandatory measurement below. */
export function sweepCrossing(q: ContactQueries, floor: number, offsets: readonly number[]) {
  return offsets.map((offset) => {
    const y = floor + 0.9 + 0.01;
    const west: Vec3 = [1, y, 32 + offset],
      east: Vec3 = [35, y, 32 + offset];
    return { offset, outbound: q.sweep(west, east), inbound: q.sweep(east, west) };
  });
}

interface SupportFault {
  /** Queried sole position and native result, including wrong-owner hits and unknown coverage. */
  readonly at: Vec3;
  readonly hit: SolidRayResult;
}

/** @param q - Solid-only, attributed Havok rays (not interpolated builder heights).
 * @param ids - Only the expected pavement or span may carry the actor in its X interval.
 * @param floor - Independently measured datum. @returns All failed samples and the sample count.
 * Five lateral transects test both foot margins and the near edges of the clear lane. Every
 * quarter metre is checked, with 15.625 mm probes either side of both street-to-deck seams.
 * This is sampled evidence of support, NOT proof of all sub-sample gaps or of live readiness. */
export function surveyCrossingSupport(q: ContactQueries, ids: CrossingOwners, floor: number) {
  const stations = new Set([2 - 1 / 64, 2 + 1 / 64, 30 - 1 / 64, 30 + 1 / 64]);
  for (let i = 0; i <= 136; i++) stations.add(1 + i / 4);
  const failures: SupportFault[] = [];
  let samples = 0;
  for (const x of stations) {
    // Exactly on the zero-width seam either adjacent body may win Havok's closest-hit tie;
    // the independently situated samples on either side must each name their unique owner.
    const owners: readonly DurableId[] =
      x < 2
        ? [ids.west]
        : x === 2
          ? [ids.west, ids.bridge]
          : x < 30
            ? [ids.bridge]
            : x === 30
              ? [ids.bridge, ids.east]
              : [ids.east];
    for (const dz of [-1.4375, -0.34375, 0, 0.34375, 1.4375]) {
      const z = 32 + dz;
      const hit = q.ray([x, floor + 0.08, z], [x, floor - 0.08, z]);
      samples++;
      if (
        hit.kind !== "Hit" ||
        !owners.includes(hit.owner) ||
        hit.normal[1] < 0.99 ||
        Math.abs(hit.position[1] - floor) > 1e-4
      )
        failures.push({ at: [x, floor, z], hit });
    }
  }
  return { samples, failures };
}
