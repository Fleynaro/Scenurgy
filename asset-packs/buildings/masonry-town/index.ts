import type { GalleryMesh, GalleryModel, GalleryStock } from "@scenurgy/asset-sdk";
import { Draft, type Finish } from "../houses/draft";
import { mesh, slot } from "../houses/mesh";
import { houses } from "../houses/symbols";
import { buildingDamage } from "../fracture";
import { court } from "./court";
import { tiled } from "./roof";
import { house, loggia } from "./house";
import type { HillProfile } from "./profile";

export {
  hillProfile,
  masonryAccess,
  HillFault,
  type HillKind,
  type HillCommission,
  type HillProfile,
} from "./profile";
export type { HillAccess, MasonryBearing } from "./access";

/** Palette never carries inherited light, windows or electrical fittings.
 * Base stock is metric and the renderer owns normal detail and tier. */
function palette(p: HillProfile) {
  const colour = (rgb: number, roughness: number, stock: GalleryStock, metallic = 0) => ({
    color: [(rgb >>> 16) / 255, ((rgb >>> 8) & 255) / 255, (rgb & 255) / 255] as const,
    roughness,
    stock,
    metallic,
    weathering: p.wear,
  });
  return {
    stone: colour(p.stoneColour, 0.84, "ashlar"),
    mortar: colour(0xdac49e, 0.89, "stone"),
    worn: colour(0xac8d6a, 0.923, "stone"),
    plaster: colour(p.wallColour, 0.873, "plaster"),
    beam: colour(0x5b4230, 0.877, "timber"),
    wood: colour(0x997452, 0.828, "upright"),
    accent: colour(p.shutterColour, 0.779, "upright"),
    trim: colour(0xb18f64, 0.769, "timber"),
    tile: colour(0x9e593e, 0.823, "ceramic"),
    roof: colour(p.roofColour, 0.881, "clay"),
    floor: colour(0xbb9165, 0.823, "stone"),
    glass: {
      ...colour(0x334347, 0.398, "glass"),
      clearFinish: 0.1,
      ...(p.interior && { opacity: 0.42 }),
    },
    metal: colour(0x40352b, 0.61, "metal", 0.61),
  } satisfies Partial<Record<Finish, unknown>>;
}

// Construction meaning and injury response remain independent of the hue.
const substrates: Record<Finish, string> = {
  stone: "stone",
  mortar: "stone",
  worn: "stone",
  plaster: "plaster",
  beam: "wood",
  wood: "wood",
  accent: "wood",
  trim: "wood",
  tile: "ceramic",
  roof: "ceramic",
  floor: "stone",
  glass: "glass",
  metal: "metal",
  wall: "plaster",
  panel: "wood",
  brick: "brick",
  dark: "stone",
  light: "stone",
  rail: "wood",
};

/** @param p - Immutable admitted geometry. @param lod - Requested stock only.
 * @param damage - Independent transient authoring preview. This does not install
 * destruction or colliders into a game. @returns Transferable native stock. */
export function masonryBuilding(p: HillProfile, lod: 0 | 1 | 2, damage = false): GalleryModel {
  const d = new Draft(lod);
  if (p.kind === "masonry-court") court(d, p);
  else {
    if (p.kind === "masonry-house") house(d, p);
    else loggia(d, p);
    tiled(d, p);
  }
  const colours = palette(p),
    owners = new Map(d.shapes.map((shape) => [slot(shape), shape]));
  const meshes: GalleryMesh[] = mesh(d).map((batch) => {
    const role = batch.id as keyof typeof colours,
      swatch = colours[role];
    if (!Object.hasOwn(colours, batch.id)) throw Error("Missing masonry pigment");
    const surfaces = batch.surfaces.map((r) => {
      const shape = owners.get(r.slot);
      if (!shape) throw Error("Lost masonry surface: " + r.slot);
      return {
        ...r,
        part: shape.id,
        ...(p.interior && { partType: houses.key(shape.type) }),
        substance: houses.key(substrates[shape.finish]),
      };
    });
    return {
      positions: batch.positions,
      normals: batch.normals,
      indices: batch.indices,
      ...swatch,
      material: houses.paint(role),
      part: surfaces.length === 1 ? (surfaces[0]?.part ?? role) : role,
      surfaces,
    };
  });
  return damage ? buildingDamage(d, substrates, p.floor || 2.9, meshes) : { meshes };
}
