import type { PageInput, Parts, Reservation, VectorMap } from "../contracts";
import { Landscape, LandSurface } from "./fields";
import { reservations, surveyCaves } from "./caves";
import { excavate } from "./gallery";
import { surfaceMeshes } from "./surface";

export { surfaceMeshes };

/** @returns One job's functional terrain/water sampler and fixed excavation
 * grants. It is not durable state or a renderer object. */
export function surfaceFor(map: VectorMap) {
  const landscape = new Landscape(map),
    survey = surveyCaves(map, landscape);
  return Object.assign(new LandSurface(landscape, survey.portals), survey);
}

/** @returns Reserved excavation columns, available before any infill pass. */
export function caveReservations(
  map: VectorMap,
  surface = surfaceFor(map),
): readonly Reservation[] {
  return reservations(surface.portals);
}

export function buildTerrain(
  input: PageInput,
  surface: ReturnType<typeof surfaceFor>,
): Promise<Parts> {
  const { bounds, signal } = input;
  const portals = surface.portals.filter(
    (p) =>
      p.bounds.min.x < bounds.max.x &&
      p.bounds.min.z < bounds.max.z &&
      p.bounds.max.x >= bounds.min.x &&
      p.bounds.max.z >= bounds.min.z,
  );
  const instances = surfaceMeshes(
    bounds,
    surface,
    (x, z) =>
      portals.some(
        ({ collar }) =>
          x > collar.min.x && x < collar.max.x && z > collar.min.z && z < collar.max.z,
      ),
    signal,
  );
  for (const p of portals) {
    signal?.throwIfAborted();
    const cut = excavate(p, surface, bounds);
    if (cut) instances.push(cut);
  }
  return Promise.resolve({
    instances,
    issues: surface.issues,
    dependencies: [],
    reservations: reservations(portals),
  });
}
