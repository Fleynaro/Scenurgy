import type { PageInput, Parts, XZ } from "../contracts";
import { type surfaceFor, surfaceMeshes } from "../terrain";
import { planting } from "../terrain/vegetation";
import { streets } from "../urban";
import { frontages } from "../urban/frontage";
import { massingOptions } from "../urban/infill";
import { Skyline } from "../urban/skyline";
import { offset } from "../urban/metric";
import { type SurveyInput } from "../urban/district";
import { skylineRecipe } from "../resolver/buildings";
import type { RequiredPlan } from "./placements";
import { dice, inBounds, owner, PAGE_SIZE, pageBounds } from "./geometry";

/** @param input - Aligned 2x2 survey and the ordinary placement exclusions.
 * @param surface - The foreground land kernel. @param required - Once-per-map
 * required sites, not a second allocation of the director's quota.
 * @returns Non-interactive preview batches separated by owner page. Never
 * submit these as native instances, physics, picking or semantic evidence.
 *
 * Survey only once for the four pages. An entire sector is keyed by absolute
 * signed coordinates; changing the camera does not reroll any neighbour.
 * Full pavement, vegetation, required detail and proof of fit remain owned
 * by the native window when it arrives. */
export function horizon(
  input: PageInput & SurveyInput,
  surface: ReturnType<typeof surfaceFor>,
  required: RequiredPlan,
): Parts {
  const { bounds, signal, contextAt } = input;
  signal?.throwIfAborted();
  const network = streets(input, surface);
  const lots = frontages(network, input, surface);
  const reservations = [
    ...input.reservations,
    ...network.paved.map(({ id, run }) => ({ id, bounds: run.bounds })),
    ...lots.map(({ id, bounds }) => ({ id, bounds })),
  ];
  const batches = new Map<number, Skyline>();
  // The quadrant partition never hashes a global metre coordinate to 32 bits.
  const batch = (at: XZ) => {
    const p = owner(at);
    const key = (p.x - input.page.x) * 2 + (p.z - input.page.z);
    let b = batches.get(key);
    if (!b) {
      b = new Skyline(pageBounds(p).min);
      batches.set(key, b);
    }
    return b;
  };
  for (const piece of network.pieces)
    if (inBounds(bounds, piece.at)) {
      signal?.throwIfAborted();
      batch(piece.at).road(piece, contextAt(piece.at));
    }
  for (const lot of lots)
    if (inBounds(bounds, lot.at)) {
      signal?.throwIfAborted();
      for (const option of massingOptions(lot, input)) {
        const values = skylineRecipe(option);
        if (!values) continue;
        const porch = option.classId === "house" || option.classId === "tavern";
        const base = offset(lot.at, lot.yaw, 0, porch ? -0.5 : 0);
        batch(lot.at).building(lot.id, { ...base, y: surface.groundAt(lot.at) }, lot.yaw, values);
        break;
      }
    }
  for (const p of required.placements)
    if (inBounds(bounds, p.pivot)) {
      const values = skylineRecipe(p.request);
      if (values) batch(p.pivot).building(p.reservation.id, p.at, p.yaw, values);
    }
  for (const { id, p, site } of planting({ ...input, reservations }, surface, true)) {
    batch(p).tree(id, { ...p, y: surface.groundAt(p) }, site.yaw, dice(site.seed, "crown"));
  }
  const instances = [];
  for (let x = bounds.min.x; x < bounds.max.x; x += PAGE_SIZE)
    for (let z = bounds.min.z; z < bounds.max.z; z += PAGE_SIZE) {
      const at = { x, y: 0, z };
      const b = pageBounds(owner(at));
      const relief = surfaceMeshes(b, surface, () => false, signal, contextAt, true);
      const mass = batch(at).finish();
      const meshes = relief.flatMap((i) => i.meshes);
      if (mass) meshes.push(mass);
      instances.push({
        id: JSON.stringify(["horizon", x, z]),
        at,
        yaw: 0,
        classId: "survey",
        providerId: "generation:horizon",
        meshes,
      });
    }
  return {
    instances,
    reservations: [],
    dependencies: [],
    issues: [...surface.issues, ...network.issues],
  };
}
