import {
  apertures,
  type WindowProgram,
  buildingDamage,
  publishBuildingMotion,
} from "@scenurgy/buildings-pack/architecture";
import type { GalleryMesh, GalleryModel } from "@scenurgy/asset-sdk";
import type { GalleryFinish } from "@scenurgy/asset-sdk/gallery-provider";
import { mesh, slot } from "@scenurgy/buildings-pack/houses/mesh";
import type { Draft, Finish, Shape } from "@scenurgy/buildings-pack/houses/draft";
import { roofLots, type RoofLots } from "./roof-lots";
import { parseSymbol } from "@scenurgy/contracts";

/** @param name - Locally declared catalog symbol, independent of mesh order. */
export const key = (name: string) => parseSymbol("russia:" + name, "/russia");
/** @param role - Finish family; the same paint may be applied to different stock. */
export const paint = (role: Finish) => key("finish." + role);

/** Derive a transferable Models projection from one real building survey.
 * @param d - Already culled requested level, with interaction owners.
 * @param substances - Physical substrates, not the finish of their paint.
 * @param palette - Authored PBR descriptors, interpreted by the shared material tier.
 * @param storeyHeight - Local scale in metres used for the optional damage profile.
 * @param destructible - True only for the opted-in inspection sandbox.
 * @param program - Facade occupancy, independent of materials and paint lots.
 * @param facts - Builder's measured dimensions and counts.
 * @param tint - Optional paint lot multiplier in linear space. No illumination.
 * @param solidCores - Exact closed stock where occupied flats are intentionally unmodeled.
 * @param roofing - Optional metal sheet or membrane installation lots.
 * @param rooms - Physical rooms replace synthetic room charts behind glazing.
 * @returns Ordered per-slot picks, not one Babylon draw for every opening.
 */
export function project(
  d: Draft,
  substances: Record<Finish, string>,
  palette: Record<Finish, GalleryFinish>,
  storeyHeight: number,
  destructible: boolean,
  program: WindowProgram,
  facts: Record<string, string | number>,
  tint?: (shape: Shape) => number,
  solidCores?: ReadonlySet<string>,
  roofing?: RoofLots,
  rooms = false,
): GalleryModel {
  const owners = new Map(d.shapes.map((s) => [slot(s), s]));
  // Transparent room glazing already exposes the physical space behind it.
  const aperture = apertures(d, destructible || rooms, program);
  const rolls = roofing ? roofLots(d, roofing, palette.roof.stock === "asphalt") : undefined;
  const meshes = mesh(d, undefined, rolls?.sections).map((batch): GalleryMesh => {
    let colors: Float32Array | undefined;
    const surfaces = batch.surfaces.map((r) => {
      const s = owners.get(r.slot);
      if (!s) throw Error("Unknown housing slot " + r.slot);
      const factor = tint?.(s) ?? 1;
      const lots = s.finish === "roof" ? rolls?.pigment.get(s) : undefined;
      if (factor !== 1 || lots) {
        const first = batch.indices[r.firstIndex] ?? 0;
        // Draft stock never shares vertices across owner ranges. Allocate this
        // stream only in batches that genuinely need per-occurrence variation.
        colors ??= new Float32Array((batch.positions.length / 3) * 4).fill(1);
        for (let i = r.firstIndex; i < r.firstIndex + r.indexCount; i++) {
          const index = batch.indices[i];
          if (index === undefined) throw Error("Invalid housing index");
          colors[index * 4] = colors[index * 4 + 1] = colors[index * 4 + 2] =
            factor * (lots?.[index-first] ?? 1);
        }
      }
      return {
        ...r,
        part: s.id,
        partType: key(s.type),
        substance: key(substances[s.finish]),
        ...aperture(s),
      };
    });
    const first = surfaces[0],
      role = first && owners.get(first.slot)?.finish;
    if (!role) throw Error("Empty building batch");
    const { rgb, ...parameters } = palette[role];
    return {
      ...parameters,
      part: role,
      material: paint(role),
      color: [(rgb >>> 16) / 255, ((rgb >>> 8) & 255) / 255, (rgb & 255) / 255],
      positions: batch.positions,
      normals: batch.normals,
      indices: batch.indices,
      ...(colors ? { colors } : {}),
      surfaces,
    };
  });
  if (!destructible) return publishBuildingMotion(d, { meshes, facts });
  const damage = buildingDamage(d, substances, storeyHeight, meshes);
  if (!solidCores?.size) return publishBuildingMotion(d, { ...damage, facts });
  // Model an occupied residential mass at a structural stock scale, not as
  // disconnected wafer panels. Never fill a real opening, enclose a balcony
  // or promote incidental glazing, trim or a foundation into fracture stock.
  const matched = new Set<string>();
  const components = damage.fracture.components.map((c) => {
    if (!solidCores.has(c.part)) return c;
    if (c.fixed || (c.coreKind !== "masonry" && c.coreKind !== "wood") || c.breakaway)
      throw Error("Not an occupied timber or masonry core: " + c.part);
    matched.add(c.part);
    return { ...c, solid: true };
  });
  if (matched.size !== solidCores.size || d.shapes.some((s) => solidCores.has(s.id) && s.points))
    throw Error("Missing or open occupied volume");
  const section = { pitch: 0.34, ...(matched.size > 1 ? { composite: true as const } : {}) };
  return publishBuildingMotion(d, {
    meshes: damage.meshes,
    fracture: { ...damage.fracture, section, components },
    facts,
  });
}
