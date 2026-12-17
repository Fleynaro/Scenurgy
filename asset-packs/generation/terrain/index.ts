import type { PageInput, Parts, Reservation, VectorMap, XZ } from "../contracts";
import type { ParkCover } from "../urban/amusement/ground-pockets";
import { Landscape, LandSurface } from "./fields";
import { prepareExcavations, reservations, surveyCaves } from "./caves";
import { excavate } from "./gallery";
import { surfaceMeshes } from "./surface";
import type { AuthoredMeadows } from "./authored-meadow";
import { farmAccess } from "./driveway";
import { approaches } from "./access";
import { furnishBeach } from "./beach";
import { populate } from "./vegetation";
import { unresolvedBasins } from "./basins";
import { surveyBearing } from "./bearing";
import { coastalWater, type WaterOptics } from "./coastal-water";

export { prepareExcavations, surfaceMeshes };
/** Shared signed survey and clipper for street/shore contact probes. */
export { approaches, shoreTowns } from "./access";
export { promenade } from "./promenade";

/** @returns One job's functional terrain/water sampler and fixed excavation
 * grants. It is not durable state or a renderer object. */
export function surfaceFor(
  map: VectorMap,
  surveyLocal: ReturnType<typeof prepareExcavations> = surveyCaves,
  optics: WaterOptics = coastalWater(map),
) {
  const landscape = new Landscape(map, optics),
    survey = surveyLocal(map, landscape);
  const surface = new LandSurface(landscape, survey.portals);
  return Object.assign(surface, survey, {
    bearing: (footprint: readonly XZ[]) => surveyBearing(surface, footprint),
  });
}

/** Keep planning on the original surface; only draw and actual ground
 * contacts in certified free land see the shared additive knot sampler. */
export function soilWithInland(
  surface: ReturnType<typeof surfaceFor>,
  lift: (x:number,z:number)=>number,
  apronDetail: (p:XZ)=>boolean,
) {
  const output=new LandSurface(surface.landscape,surface.works,lift,apronDetail);
  return Object.assign(output,{
    portals:surface.portals,
    issues:surface.issues,
    bearing:(footprint:readonly XZ[])=>surveyBearing(output,footprint),
  });
}


/** @returns Reserved excavation columns, available before any infill pass. */
export function caveReservations(
  map: VectorMap,
  surface = surfaceFor(map),
): readonly Reservation[] {
  return reservations(surface.portals);
}

export async function buildTerrain(
  input: PageInput,
  surface: ReturnType<typeof surfaceFor>,
  parkCover?: ParkCover,
  meadow?: AuthoredMeadows,
): Promise<Parts> {
  const { bounds, signal } = input;
  const basins = unresolvedBasins(input.map, bounds, signal);
  const portals = surface.portals.filter(
    (p) =>
      p.bounds.min.x < bounds.max.x &&
      p.bounds.min.z < bounds.max.z &&
      p.bounds.max.x >= bounds.min.x &&
      p.bounds.max.z >= bounds.min.z,
  );
  // Soil and clipped water never project beyond this exact owner.
  // Portal collars are still generated; a clipped neighbour may need one.
  const instances =
    input.crop &&
    (bounds.min.x >= input.crop.max.x ||
      bounds.max.x <= input.crop.min.x ||
      bounds.min.z >= input.crop.max.z ||
      bounds.max.z <= input.crop.min.z)
      ? []
      : surfaceMeshes(
          bounds,
          surface,
          (x, z) =>
            portals.some(
              ({ collar }) =>
                x > collar.min.x && x < collar.max.x && z > collar.min.z && z < collar.max.z,
            ),
          signal,
          input.contextAt,
          false,
          undefined,
          parkCover,
          meadow?.(bounds, input.reservations),
        );
  for (const p of portals) {
    signal?.throwIfAborted();
    const cut = excavate(p, surface, bounds, input.contextAt);
    if (cut) instances.push(cut);
  }
  const shoreAccess = approaches(input, surface);
  const farm = farmAccess(input, surface);
  if (farm) instances.push(farm.paving);
  const access = farm
    ? {
        runs: shoreAccess.runs,
        used: (p: XZ, r: number) => farm.used(p, r) || shoreAccess.used(p, r),
      }
    : shoreAccess;
  const cover = await populate(input, surface, access);
  const shore = await furnishBeach(input, surface, access);
  instances.push(...cover.instances, ...shore.instances);
  return {
    instances,
    issues: [...surface.issues, ...basins, ...cover.issues, ...shore.issues],
    dependencies: [...cover.dependencies, ...shore.dependencies],
    reservations: reservations(portals),
  };
}
