import type { FractureComponent, FractureRecipe, GalleryModel } from "@scenurgy/asset-sdk";
import type { LevelPlan } from "../plan/search";
import type { Finish } from "../plan/spec";
import { address } from "./assembly";
import { substance, type Paint } from "./surface";

// These are art controls in Gallery metres, not physical material constants.
// The game envelope is a single inward-facing sheet. Stock depth describes
// material BEHIND it: do not generate a second, room-spanning wall or close
// a socket the director deliberately left open.
type Stock = Pick<
  FractureComponent,
  "coreKind" | "coreColor" | "toughness" | "roughness" | "thickness"
>;
const stock = {
  alloy: {
    coreKind: "metal",
    coreColor: [0.33, 0.35, 0.37],
    thickness: 0.2,
    toughness: 0.72,
    roughness: 0.45,
  },
  stone: {
    coreKind: "masonry",
    coreColor: [0.52, 0.47, 0.41],
    thickness: 0.34,
    toughness: 0.8,
    roughness: 0.89,
  },
  plaster: {
    coreKind: "masonry",
    coreColor: [0.69, 0.64, 0.55],
    thickness: 0.055,
    toughness: 0.28,
    roughness: 0.68,
  },
  glass: {
    coreKind: "glass",
    coreColor: [0.63, 0.81, 0.85],
    thickness: 0.012,
    toughness: 0.08,
    roughness: 0.97,
  },
  polymer: {
    coreKind: "polymer",
    coreColor: [0.56, 0.54, 0.5],
    thickness: 0.022,
    toughness: 0.21,
    roughness: 0.49,
  },
  plant: {
    coreKind: "wood",
    coreColor: [0.48, 0.43, 0.26],
    thickness: 0.008,
    toughness: 0.04,
    roughness: 0.86,
  },
} as const satisfies Record<ReturnType<typeof substance>, Stock>;

// Resolve the actual surface writer's paint identifiers. Kept exhaustive so
// adding a new slot cannot quietly assign alloy to an unknown material.
const paints = {
  calcite: true,
  basalt: true,
  wainscot: true,
  wall: true,
  deck: true,
  rib: true,
  pipe: true,
  accent: true,
  leaves: true,
  light: true,
  button: true,
  glass: true,
  cavity: true,
  diffuser: true,
  worn: true,
  steel: true,
} as const satisfies Record<Paint, true>;
const bySlot = new Map((Object.keys(paints) as Paint[]).map((p) => ["levels:" + p, p]));

/** @param model - Exact post-cut inspection projection, never a World recipe.
 * @param plan - Solved modules; each room and passage can have its own finish.
 * @returns One local response per visible owner, without copying a mesh or
 * trusting the first material of the entire connected layout. */
export function levelFracture(model: GalleryModel, plan: LevelPlan): FractureRecipe {
  const styles = new Map<string, Finish>();
  for (const module of [...plan.rooms, ...plan.links]) styles.set(address(module), module.finish);
  const components = new Map<string, FractureComponent>();
  for (const mesh of model.meshes) {
    const finish = styles.get(mesh.part),
      paint = bySlot.get(mesh.material);
    if (!finish || !paint || !mesh.surfaces) throw Error("Unbound level fracture stock");
    const material = substance(paint, finish),
      response = stock[material];
    for (const range of mesh.surfaces) {
      const part = range.part;
      // Skin marks real enclosure faces as contact even at offset zero.
      // Cutaway preserves this provenance on partially clipped ranges. Never
      // infer containment from the draw name: the same paint is also used
      // for removable door leaves, decorative cladding and service panels.
      const backed =
        "contactOffset" in range && material !== "glass" && !part.startsWith(mesh.part + ".door.");
      const previous = components.get(part);
      if (previous?.recessDepth !== undefined || (previous && !backed && paint !== "diffuser"))
        continue;
      components.set(part, {
        part,
        ...response,
        ...(backed
          ? { recessDepth: response.thickness * 0.68 }
          : {
              thickness: Math.min(response.thickness, finish.trim * 0.58),
              ...(material === "glass" || material === "polymer" || material === "plant"
                ? { breakaway: true }
                : {}),
            }),
      });
    }
  }
  // Use a local architectural reference rather than the diagonal of the
  // entire map. Appending a distant wing must not magnify a local chip.
  return { scale: 9, body: "anchored", components: [...components.values()] };
}
