import {
  applyPose,
  rotateVector,
  type GalleryGeometryQuality,
  type GalleryMesh,
  type GalleryModel,
} from "@scenurgy/asset-sdk";
import type { GalleryFinish } from "@scenurgy/asset-sdk/gallery-provider";
import { mountMechanismControl } from "@scenurgy/asset-sdk/mechanisms";
import { buildingDamage } from "../fracture";
import type { Draft, Finish, V } from "../houses/draft";
import { publishBuildingMotion } from "../houses/gallery-motion";
import { slot } from "../houses/mesh";
import { houses } from "../houses/symbols";
import { inspectJoinery } from "../inspection";
import { apertures } from "../surface";
import { palette, substances } from "./materials";
import type { Industrial } from "./parameters";
import { survey } from "./survey";

/** @param d - Site survey. No child draw buffers are allocated.
 * @param recipe - Exact industrial hall and service inventory.
 * @param id - Distinct, persistent layout address; does not depend on LOD or iteration.
 * @param position - Origin in site metres, +Y up.
 * @param cut - Inspection storey (zero retains the whole shell).
 * @param yaw - Radians; a positive quarter turn points the +Z facade east.
 *
 * Positions, normals, assemblies and mechanism pivots all share the same rigid
 * mount. The child's final rotation is about Y, so adding yaw composes even
 * pitched doors without converting through Euler angles a second time. */
export function mountIndustrial(
  d: Draft,
  recipe: Industrial,
  id: string,
  position: V,
  cut = 0,
  yaw = 0,
): void {
  const pose = { position, rotation: [0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)] as const };
  const point = (v: V) => applyPose(v, pose),
    part = (key: string) => id + "." + key;
  const parent = (owner?: string) =>
    !owner || owner === "building" || owner === "house" ? id : part(owner);
  // An extra building between existing ones must not reroll their cladding.
  const seed = Math.floor(d.random(id + ".hall") * 0x100000000);
  const child = survey(
    recipe,
    seed,
    d.level,
    Math.min(recipe.floors, cut),
    undefined,
    d.interactive,
  ).d;
  d.group(id, "IndustrialHall", position, "building");
  for (const [key, g] of child.groups) {
    if (key === "building" || key === "house") continue;
    d.group(part(key), g.type, point(g.position), parent(g.parent), g.windowUse);
  }
  for (const s of child.shapes) {
    d.shapes.push({
      ...s,
      id: part(s.id),
      center: point(s.center),
      ...(s.points ? { points: s.points.map(point) } : {}),
      ...(s.outward ? { outward: rotateVector(s.outward, pose.rotation) } : {}),
      options: {
        ...s.options,
        parent: parent(s.options.parent),
        rotateY: (s.options.rotateY ?? 0) + yaw,
      },
    });
  }
  for (const c of child.galleryControls)
    d.galleryControls.push(mountMechanismControl(c, { pose, part, path: [id] }));
}

/** A compound may dedicate an otherwise unused role to a distinct finish,
 * e.g. a painted concrete tower, without changing the Industrial provider. */
type Coatings = Partial<Record<Finish, { substance: string; appearance: GalleryFinish }>>;

/** @param d - Mounted site including standalone components and surveyed halls.
 * @param recipe - Site-wide swatches and physical materials.
 * @param damage - Build opt-in fracture from this exact geometry, never a second survey.
 * @param quality - Independent geometry setting; authored joins upgrade only at Near.
 * @param facts - Builder-specific counts and public identifier.
 * @param coatings - Optional compound-specific pairs of stock and finish.
 * @param bindStock - Publish measured game contact roles for an occupied venue.
 * @returns One batch per occupied finish. Combined owner IDs preserve window
 * charts, live gates, separate lamp groups, and contacts across all children. */
export function industrialModel(
  d: Draft,
  recipe: Industrial,
  damage: boolean,
  quality: GalleryGeometryQuality,
  facts: GalleryModel["facts"],
  coatings: Coatings = {},
  bindStock = false,
): GalleryModel {
  const finishes = palette(recipe),
    stock = substances(recipe);
  const owners = new Map(d.shapes.map((s) => [slot(s), s]));
  const aperture = apertures(
    d,
    damage || (!d.level && recipe.interior) || recipe.glassOpacity < 0.5,
    "service",
  );
  const detail = inspectJoinery(d, quality);
  const meshes = detail.batches.map((batch): GalleryMesh => {
    const surfaces = batch.surfaces.map((range) => {
      const shape = owners.get(range.slot);
      if (!shape) throw Error("Unbound industrial compound surface");
      return {
        ...range,
        part: shape.id,
        ...aperture(shape),
        ...(bindStock && {
          partType: houses.key(shape.type),
          substance: houses.key(coatings[shape.finish]?.substance ?? stock[shape.finish]),
        }),
      };
    });
    const first = surfaces[0],
      role = first && owners.get(first.slot)?.finish;
    if (!role) throw Error("Empty industrial compound batch");
    const material = houses.paint(role),
      coat = coatings[role],
      appearance = coat?.appearance ?? finishes[material];
    if (!appearance) throw Error("Missing industrial compound finish");
    if (coat) stock[role] = coat.substance;
    const { rgb, ...settings } = appearance;
    return {
      ...settings,
      part: role,
      material,
      color: [(rgb >>> 16) / 255, ((rgb >>> 8) & 255) / 255, (rgb & 255) / 255],
      positions: batch.positions,
      normals: batch.normals,
      indices: batch.indices,
      surfaces,
    };
  });
  return publishBuildingMotion(d, {
    ...(damage ? buildingDamage(d, stock, recipe.storeyHeight, meshes) : { meshes }),
    facts: {
      ...detail.facts,
      ...facts,
      LOD: d.level,
      "Visible parts": new Set(d.shapes.map((s) => s.id)).size,
    },
  });
}
